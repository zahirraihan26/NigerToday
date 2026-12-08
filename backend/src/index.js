const app = require("./app");
const config = require("./config/config");
const logger = require("./config/logger");
const connectDatabase = require("./config/database");
const {
  startRenewalReminderJob,
  stopRenewalReminderJob,
} = require("./jobs/renewalReminder.job");

// My Local IP Address
const myIp = process.env.BACKEND_IP;

let server;
const exitHandler = async () => {
  await stopRenewalReminderJob().catch(() => {});
  if (server) {
    server.close(() => {
      logger.info("Server closed");
      process.exit(1);
    });
  } else {
    process.exit(1);
  }
};

const unexpectedErrorHandler = (error) => {
  logger.error(error);
  exitHandler();
};

process.on("uncaughtException", unexpectedErrorHandler);
process.on("unhandledRejection", unexpectedErrorHandler);

if (process.env.VERCEL) {
  module.exports = app;
} else {
  connectDatabase()
    .then(() => {
      startRenewalReminderJob();
      server = app.listen(config.port, myIp, () => {
        logger.info(`Listening to ip http://${myIp}:${config.port}`);
      });

      const socketIo = require("socket.io");
      const socketIO = require("./utils/socketIO");
      const io = socketIo(server, {
        cors: {
          origin: "*",
        },
      });

      socketIO(io);
      global.io = io;
    })
    .catch(unexpectedErrorHandler);

  const shutdownGracefully = async (signal) => {
    logger.info(`${signal} received`);
    await stopRenewalReminderJob().catch(() => {});
    if (server) {
      server.close(() => {
        logger.info("HTTP server closed");
        process.exit(0);
      });
    } else {
      process.exit(0);
    }
  };

  process.on("SIGTERM", () => shutdownGracefully("SIGTERM"));
  process.on("SIGINT", () => shutdownGracefully("SIGINT"));
}
