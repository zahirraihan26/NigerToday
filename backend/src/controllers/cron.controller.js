const { runRenewalReminderJob } = require("../jobs/renewalReminder.job");
const config = require("../config/config");

const renewalReminder = async (req, res, next) => {
  const secret = config.cronSecret;

  if (!secret || req.get("authorization") !== `Bearer ${secret}`) {
    return res.sendStatus(401);
  }

  try {
    const sentCount = await runRenewalReminderJob();
    return res.status(200).json({ sentCount });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  renewalReminder,
};