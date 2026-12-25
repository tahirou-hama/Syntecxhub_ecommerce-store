import app from "./app.js";
import { env } from "./config/env.js";
import {
  connectDatabase,
  disconnectDatabase,
} from "./infrastructure/database/connection.js";

let server;
let isShuttingDown = false;
let shutdownTimeout;

const startServer = async () => {
  try {
    await connectDatabase();

    server = app.listen(env.PORT, () => {
      console.log(
        `E-Commerce Store API listening on port ${env.PORT} (${env.NODE_ENV})`
      );
    });

    server.on("error", async (error) => {
      console.error("HTTP server error:", error);

      try {
        await disconnectDatabase();
      } catch (databaseError) {
        console.error("Database cleanup error:", databaseError);
      }

      process.exitCode = 1;
    });
  } catch (error) {
    console.error("Failed to start the server:", error.message);

    try {
      await disconnectDatabase();
    } catch (databaseError) {
      console.error("Database cleanup error:", databaseError);
    }

    process.exitCode = 1;
  }
};

const shutdown = (signal) => {
  if (isShuttingDown) {
    console.log("Shutdown already in progress.");
    return;
  }

  isShuttingDown = true;

  console.log(`${signal} received. Shutting down gracefully...`);

  shutdownTimeout = setTimeout(() => {
    console.error("Graceful shutdown timeout. Forcing exit.");
    process.exit(1);
  }, 10000);

  shutdownTimeout.unref();

  const closeResources = async () => {
    try {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => {
            if (error) {
              reject(error);
              return;
            }

            resolve();
          });
        });
      }

      await disconnectDatabase();

      console.log("Server and database closed successfully.");
    } catch (error) {
      console.error("Error during shutdown:", error);
      process.exitCode = 1;
    } finally {
      clearTimeout(shutdownTimeout);
    }
  };

  closeResources();
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();
