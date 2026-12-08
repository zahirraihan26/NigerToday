const httpStatus = require("http-status");
const { runRenewalReminderJob } = require("../jobs/renewalReminder.job");
const { ReminderLog } = require("../models");
const config = require("../config/config");
const catchAsync = require("../utils/catchAsync");
const response = require("../config/response");

const renewalReminder = async (req, res, next) => {
  const secret = config.cronSecret;

  if (!secret || req.get("authorization") !== `Bearer ${secret}`) {
    return res.sendStatus(401);
  }

  try {
    const summary = await runRenewalReminderJob();
    return res.status(200).json(summary);
  } catch (error) {
    return next(error);
  }
};

const runRemindersNow = catchAsync(async (req, res) => {
  const summary = await runRenewalReminderJob();

  res.status(httpStatus.OK).json(
    response({
      message: summary.skippedBecauseDisabled
        ? "Auto-reminders are currently disabled in settings"
        : `Auto-reminder check complete (${summary.sentCount} sent)`,
      status: "OK",
      statusCode: httpStatus.OK,
      data: summary,
    }),
  );
});

const getReminderLogs = catchAsync(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const logs = await ReminderLog.find()
    .populate("customerId", "fullName email")
    .sort({ createdAt: -1 })
    .limit(limit);

  res.status(httpStatus.OK).json(
    response({
      message: "Reminder logs fetched",
      status: "OK",
      statusCode: httpStatus.OK,
      data: logs,
    }),
  );
});

module.exports = {
  renewalReminder,
  runRemindersNow,
  getReminderLogs,
};
