const cron = require("node-cron");
const { Customer, ReminderLog } = require("../models");
const { sendReminderEmail } = require("../services/email.service");
const logger = require("../config/logger");

const TIME_ZONE = "Asia/Dhaka";
const REMINDER_DAYS = [7, 3, 1];
const STALE_PENDING_MINUTES = 15;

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

async function runRenewalReminderJob(now = new Date()) {
  const customers = await Customer.find({
    expiresAt: { $ne: null },
    email: { $exists: true, $ne: "" },
  }).select("_id fullName email expiresAt");

  let sentCount = 0;
  let eligibleCount = 0;
  let duplicateSkipCount = 0;

  for (const customer of customers) {
    const daysUntilExpiry = getDaysUntilExpiry(customer.expiresAt, now);
    if (!REMINDER_DAYS.includes(daysUntilExpiry) && daysUntilExpiry !== -1) continue;

    eligibleCount += 1;
    const reminder = getReminderDetails(daysUntilExpiry, customer);
    const log = await claimReminder(customer, reminder.type, now);
    if (!log) {
      duplicateSkipCount += 1;
      continue;
    }

    try {
      const delivery = await sendReminderEmail(customer.email, reminder.message);
      const recipient = customer.email.trim().toLowerCase();
      const wasAccepted = delivery.accepted.some(
        (address) => String(address).toLowerCase() === recipient,
      );
      const wasRejected = delivery.rejected.some(
        (address) => String(address).toLowerCase() === recipient,
      );

      if (!wasAccepted || wasRejected) {
        throw new Error("SMTP server did not accept the reminder recipient.");
      }

      await ReminderLog.findByIdAndUpdate(log._id, {
        $set: { status: "sent", sentAt: new Date() },
        $unset: { error: 1 },
      });
      sentCount += 1;
      logger.info(
        `SMTP accepted ${reminder.type} renewal reminder for customer ${customer._id}; messageId=${delivery.messageId}`,
      );
    } catch (error) {
      await ReminderLog.findByIdAndUpdate(log._id, {
        $set: { status: "failed", error: error.message },
      });
      logger.error(`Failed to send renewal reminder to customer ${customer._id}: ${error.message}`);
    }
  }

  logger.info(
    `Renewal reminder job finished. Eligible: ${eligibleCount}, duplicate skips: ${duplicateSkipCount}, emails accepted: ${sentCount}`,
  );
  return sentCount;
}

function startRenewalReminderJob() {
  const task = cron.schedule(
    "0 9 * * *",
    () => {
      runRenewalReminderJob().catch((error) => {
        logger.error(`Renewal reminder job failed: ${error.message}`);
      });
    },
    { timezone: TIME_ZONE },
  );

  logger.info("Renewal reminder job scheduled daily at 09:00 Asia/Dhaka");
  return task;
}

module.exports = {
  startRenewalReminderJob,
  runRenewalReminderJob,
};
