const express = require("express");
const { cronController } = require("../../controllers");

const router = express.Router();

router.get("/renewal-reminders", cronController.renewalReminder);

module.exports = router;