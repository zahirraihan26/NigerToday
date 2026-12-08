const cron = require("node-cron");
const connectDatabase = require("../config/database");
const { Customer, ReminderLog, Settings } = require("../models");
const { sendReminderEmail } = require("../services/email.service");
const { createAdminNotifications } = require("../services/notification.service");
const logger = require("../config/logger");

const CRON_EXPRESSION = "0 9 * * *";
const TIME_ZONE = "Asia/Dhaka";
const STALE_PENDING_MINUTES = 15;
const QUERY_LOOKBACK_DAYS = 3;
const QUERY_LOOKAHEAD_DAYS = 9;

const DEFAULT_REMINDER_PREFERENCES = {
  autoReminderEnabled: true,
  remind7Days: true,
  remind3Days: true,
  remind1Day: true,
  remindExpired: true,
};

let activeRunPromise = null;
let scheduledTask = null;

const getDateKey = (date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const getDaysUntilExpiry = (expiresAt, now = new Date()) => {
  const expiryDay = new Date(`${getDateKey(expiresAt)}T00:00:00Z`);
  const today = new Date(`${getDateKey(now)}T00:00:00Z`);
  return Math.round((expiryDay - today) / 86400000);
};

const loadEffectiveReminderPreferences = async () => {
  const latestSettings = await Settings.findOne().sort({ updatedAt: -1 }).lean();
  const saved = latestSettings?.reminders || {};
  return {
    autoReminderEnabled: saved.autoReminderEnabled ?? DEFAULT_REMINDER_PREFERENCES.autoReminderEnabled,
    remind7Days: saved.remind7Days ?? DEFAULT_REMINDER_PREFERENCES.remind7Days,
    remind3Days: saved.remind3Days ?? DEFAULT_REMINDER_PREFERENCES.remind3Days,
    remind1Day: saved.remind1Day ?? DEFAULT_REMINDER_PREFERENCES.remind1Day,
    remindExpired: saved.remindExpired ?? DEFAULT_REMINDER_PREFERENCES.remindExpired,
  };
};

const getEnabledReminderDays = (prefs) => {
  const days = [];
  if (prefs.remind7Days) days.push(7);
  if (prefs.remind3Days) days.push(3);
  if (prefs.remind1Day) days.push(1);
  return days;
};

const claimReminder = async (customer, reminderType, now) => {
  const key = {
    customerId: customer._id,
    expiresAt: customer.expiresAt,
    reminderType,
  };

  try {
    return await ReminderLog.create({
      ...key,
      status: "pending",
    });
  } catch (error) {
    if (error.code !== 11000) throw error;

    return ReminderLog.findOneAndUpdate(
      {
        ...key,
        $or: [
          { status: "failed" },
          {
            status: "pending",
            updatedAt: {
              $lt: new Date(now.getTime() - STALE_PENDING_MINUTES * 60000),
            },
          },
        ],
      },
      { $set: { status: "pending", error: null } },
      { new: true },
    );
  }
};

const getReminderDetails = (daysUntilExpiry, customer) => {
  const expiryDate = new Date(customer.expiresAt).toLocaleDateString("en-BD", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  if (daysUntilExpiry === -1) {
    return {
      type: "expired",
      message: `Hi ${customer.fullName}, your subscription expired yesterday (${expiryDate}). Please contact us to renew your service.`,
    };
  }

  const dayUnit = daysUntilExpiry === 1 ? "day" : "days";
  return {
    type: `${daysUntilExpiry}-${dayUnit}`,
    message: `Hi ${customer.fullName}, your subscription expires in ${daysUntilExpiry} ${dayUnit} on ${expiryDate}. Please renew to keep your service running.`,
  };
};

async function executeRenewalReminderJob(now = new Date()) {
  await connectDatabase();

  const prefs = await loadEffectiveReminderPreferences();
  if (!prefs.autoReminderEnabled) {
    logger.info("Renewal reminder job skipped: auto-reminders are disabled in settings.");
    return {
      eligibleCount: 0,
      duplicateSkipCount: 0,
      sentCount: 0,
      failedCount: 0,
      skippedBecauseDisabled: true,
    };
  }

  const enabledDays = getEnabledReminderDays(prefs);
  if (enabledDays.length === 0 && !prefs.remindExpired) {
    logger.info("Renewal reminder job skipped: all reminder intervals are disabled in settings.");
    return {
      eligibleCount: 0,
      duplicateSkipCount: 0,
      sentCount: 0,
      failedCount: 0,
      skippedBecauseDisabled: true,
    };
  }

  // Use an indexed UTC date window that covers all Dhaka calendar offsets for [-1, 7] days.
  const windowStart = new Date(now.getTime() - QUERY_LOOKBACK_DAYS * 86400000);
  const windowEnd = new Date(now.getTime() + QUERY_LOOKAHEAD_DAYS * 86400000);

  const customers = await Customer.find({
    expiresAt: { $gte: windowStart, $lte: windowEnd },
    email: { $exists: true, $ne: "" },
  }).select("_id fullName email expiresAt");

  let sentCount = 0;
  let failedCount = 0;
  let eligibleCount = 0;
  let duplicateSkipCount = 0;
  const sentCustomerNames = [];

  for (const customer of customers) {
    const trimmedEmail = typeof customer.email === "string" ? customer.email.trim() : "";
    if (!trimmedEmail) continue;

    const daysUntilExpiry = getDaysUntilExpiry(customer.expiresAt, now);
    const matchesDay = enabledDays.includes(daysUntilExpiry);
    const matchesExpired = prefs.remindExpired && daysUntilExpiry === -1;
    if (!matchesDay && !matchesExpired) continue;

    eligibleCount += 1;
    const reminder = getReminderDetails(daysUntilExpiry, customer);
    const log = await claimReminder(customer, reminder.type, now);
    if (!log) {
      duplicateSkipCount += 1;
      continue;
    }

    try {
      const delivery = await sendReminderEmail(trimmedEmail, reminder.message);
      const recipient = trimmedEmail.toLowerCase();
      const acceptedList = Array.isArray(delivery?.accepted) ? delivery.accepted : [];
      const rejectedList = Array.isArray(delivery?.rejected) ? delivery.rejected : [];
      const wasAccepted = acceptedList.some(
        (address) => String(address).trim().toLowerCase() === recipient,
      );
      const wasRejected = rejectedList.some(
        (address) => String(address).trim().toLowerCase() === recipient,
      );

      if (!wasAccepted || wasRejected) {
        throw new Error("SMTP server did not accept the reminder recipient.");
      }

      await ReminderLog.findByIdAndUpdate(log._id, {
        $set: { status: "sent", sentAt: new Date() },
        $unset: { error: 1 },
      });
      sentCount += 1;
      sentCustomerNames.push(customer.fullName);
      logger.info(
        `SMTP accepted ${reminder.type} renewal reminder for customer ${customer._id}; messageId=${delivery?.messageId || "n/a"}`,
      );
    } catch (error) {
      failedCount += 1;
      await ReminderLog.findByIdAndUpdate(log._id, {
        $set: { status: "failed", error: error.message },
      });
      logger.error(`Failed to send renewal reminder to customer ${customer._id}: ${error.message}`);
    }
  }

  if (sentCount > 0 || failedCount > 0) {
    const previewNames = sentCustomerNames.slice(0, 3).join(", ");
    const extraCount = sentCustomerNames.length > 3 ? ` and ${sentCustomerNames.length - 3} more` : "";
    const parts = [];
    if (sentCount > 0) {
      parts.push(`Sent ${sentCount} auto-reminder(s) (${previewNames}${extraCount}).`);
    }
    if (failedCount > 0) {
      parts.push(`${failedCount} reminder(s) failed to send.`);
    }

    try {
      await createAdminNotifications({
        title: failedCount > 0 ? "Auto-reminders completed with errors" : "Auto-reminders sent",
        content: parts.join(" "),
        type: "auto-reminder",
        priority: failedCount > 0 ? "high" : "medium",
      });
    } catch (notifyError) {
      logger.error(`Failed to create reminder notification: ${notifyError.message}`);
    }
  }

  logger.info(
    `Renewal reminder job finished. Eligible: ${eligibleCount}, duplicate skips: ${duplicateSkipCount}, emails accepted: ${sentCount}, failed: ${failedCount}`,
  );
  return {
    eligibleCount,
    duplicateSkipCount,
    sentCount,
    failedCount,
    skippedBecauseDisabled: false,
  };
}

function runRenewalReminderJob(now = new Date()) {
  if (activeRunPromise) {
    logger.warn("Renewal reminder job is already running; joining active execution.");
    return activeRunPromise;
  }

  activeRunPromise = executeRenewalReminderJob(now).finally(() => {
    activeRunPromise = null;
  });

  return activeRunPromise;
}

function startRenewalReminderJob() {
  if (scheduledTask) {
    return scheduledTask;
  }

  scheduledTask = cron.schedule(
    CRON_EXPRESSION,
    () => {
      runRenewalReminderJob().catch((error) => {
        logger.error(`Renewal reminder job failed: ${error.message}`);
      });
    },
    {
      timezone: TIME_ZONE,
      name: "renewal-reminder-daily",
      noOverlap: true,
    },
  );

  scheduledTask.on("execution:failed", (context) => {
    logger.error(
      `Scheduled renewal reminder execution failed: ${context?.error?.message || "Unknown error"}`,
    );
  });

  const nextRun = scheduledTask.getNextRun();
  logger.info(
    `Renewal reminder job scheduled daily at 09:00 ${TIME_ZONE}${nextRun ? ` (next run: ${nextRun.toISOString()})` : ""}`,
  );
  return scheduledTask;
}

async function stopRenewalReminderJob() {
  if (!scheduledTask) return;
  const taskToStop = scheduledTask;
  scheduledTask = null;
  await taskToStop.destroy();
  logger.info("Renewal reminder job stopped");
}

module.exports = {
  CRON_EXPRESSION,
  TIME_ZONE,
  getDateKey,
  getDaysUntilExpiry,
  getReminderDetails,
  startRenewalReminderJob,
  stopRenewalReminderJob,
  runRenewalReminderJob,
};
