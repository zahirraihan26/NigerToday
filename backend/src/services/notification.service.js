const httpStatus = require("http-status");
const mongoose = require("mongoose");
const { Notification, User } = require("../models");
const ApiError = require("../utils/ApiError");

/**
 * Create an in-app notification for every active admin and push over Socket.IO if available.
 */
const createAdminNotifications = async ({
  title,
  content,
  type = "system",
  priority = "medium",
}) => {
  const admins = await User.find({
    role: "admin",
    isDeleted: { $ne: true },
  }).select("_id");

  if (!admins.length) return [];

  const created = await Notification.insertMany(
    admins.map((admin) => ({
      userId: admin._id,
      role: "admin",
      title,
      content,
      type,
      priority,
      status: "unread",
    })),
  );

  if (global.io) {
    for (const notification of created) {
      global.io.to(`room${notification.userId}`).emit("notification", notification);
    }
  }

  return created;
};

const getNotificationsByUser = async (userId, { limit = 30 } = {}) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ userId })
      .sort({ createdAt: -1 })
      .limit(safeLimit),
    Notification.countDocuments({ userId, status: "unread" }),
  ]);

  return { notifications, unreadCount };
};

const markAsRead = async (notificationId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid notification ID");
  }

  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { $set: { status: "read" } },
    { new: true },
  );

  if (!notification) {
    throw new ApiError(httpStatus.NOT_FOUND, "Notification not found");
  }

  return notification;
};

const markAllAsRead = async (userId) => {
  const result = await Notification.updateMany(
    { userId, status: "unread" },
    { $set: { status: "read" } },
  );

  return { modifiedCount: result.modifiedCount || 0 };
};

const deleteNotification = async (notificationId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid notification ID");
  }

  const notification = await Notification.findOneAndDelete({
    _id: notificationId,
    userId,
  });

  if (!notification) {
    throw new ApiError(httpStatus.NOT_FOUND, "Notification not found");
  }

  return notification;
};

module.exports = {
  createAdminNotifications,
  getNotificationsByUser,
  markAsRead,
  markAllAsRead,
  deleteNotification,
};
