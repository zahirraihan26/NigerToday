const mongoose = require("mongoose");
const config = require("./config");
const logger = require("./logger");

let connectionPromise;

const connectDatabase = () => {
  if (mongoose.connection.readyState === 1) {
    return Promise.resolve(mongoose.connection);
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(config.mongoose.url, config.mongoose.options)
      .then(() => {
        logger.info("Connected to MongoDB");
        return mongoose.connection;
      })
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }

  return connectionPromise;
};

module.exports = connectDatabase;
