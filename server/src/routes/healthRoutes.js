import { Router } from "express";
import mongoose from "mongoose";

const router = Router();

// Liveness: confirms that the API process is responding.
router.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "E-Commerce Store API is running.",
    data: {
      status: "ok",
      timestamp: new Date().toISOString(),
    },
  });
});

// Readiness: confirms that the API can communicate with MongoDB.
router.get("/ready", (req, res) => {
  const isDatabaseReady = mongoose.connection.readyState === 1;

  res.status(isDatabaseReady ? 200 : 503).json({
    success: isDatabaseReady,
    message: isDatabaseReady
      ? "E-Commerce Store API is ready."
      : "E-Commerce Store API is not ready.",
    data: {
      status: isDatabaseReady ? "ready" : "not_ready",
      database: isDatabaseReady ? "connected" : "disconnected",
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
