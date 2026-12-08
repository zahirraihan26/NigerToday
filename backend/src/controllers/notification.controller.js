const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const response = require("../config/response");
const { notificationService } = require("../services");

const getNotifications = catchAsync(async (req, res) => {
  const data = await notificationService.getNotificationsByUser(req.user.id, {
    limit: req.query.limit,
  });

  res.status(httpStatus.OK).json(
    response({
      message: "Notifications fetched",
      status: "OK",
      statusCode: httpStatus.OK,
      data,
    }),
  );
});

const markNotificationRead = catchAsync(async (req, res) => {
  const notification = await notificationService.markAsRead(
    req.params.id,
    req.user.id,
  );

  res.status(httpStatus.OK).json(
    response({
      message: "Notification marked as read",
      status: "OK",
      statusCode: httpStatus.OK,
      data: notification,
    }),
  );
});

const markAllNotificationsRead = catchAsync(async (req, res) => {
  const result = await notificationService.markAllAsRead(req.user.id);

  res.status(httpStatus.OK).json(
    response({
      message: "All notifications marked as read",
      status: "OK",
      statusCode: httpStatus.OK,
      data: result,
    }),
  );
});

const deleteNotification = catchAsync(async (req, res) => {
  await notificationService.deleteNotification(req.params.id, req.user.id);

  res.status(httpStatus.OK).json(
    response({
      message: "Notification deleted",
      status: "OK",
      statusCode: httpStatus.OK,
      data: {},
    }),
  );
});

module.exports = {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
};
