const express = require("express");
const auth = require("../../middlewares/auth");
const { notificationController } = require("../../controllers");

const router = express.Router();

router.get("/", auth("admin"), notificationController.getNotifications);
router.patch("/read-all", auth("admin"), notificationController.markAllNotificationsRead);
router.patch("/:id/read", auth("admin"), notificationController.markNotificationRead);
router.delete("/:id", auth("admin"), notificationController.deleteNotification);

module.exports = router;
