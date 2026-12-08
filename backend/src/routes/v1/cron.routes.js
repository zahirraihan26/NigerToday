const express = require("express");
const auth = require("../../middlewares/auth");
const { cronController } = require("../../controllers");

const router = express.Router();

router.get("/renewal-reminders", cronController.renewalReminder);
router.post("/run-now", auth("admin"), cronController.runRemindersNow);
router.get("/logs", auth("admin"), cronController.getReminderLogs);

module.exports = router;
