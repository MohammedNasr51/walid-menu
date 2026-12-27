import "dotenv/config";
import mongoose from "mongoose";
import app from "./app.ts";
import { env, validateProductionEnvironment } from "./config.ts";

if (process.env.NODE_ENV !== "test") {
  validateProductionEnvironment();
  mongoose
    .connect(env.mongoUri, {
      maxPoolSize: env.mongoMaxPoolSize,
      minPoolSize: Math.min(env.mongoMinPoolSize, env.mongoMaxPoolSize),
      serverSelectionTimeoutMS: env.mongoServerSelectionTimeoutMs,
      socketTimeoutMS: env.mongoSocketTimeoutMs,
    })
    .then(() => {
      const server = app.listen(env.port, env.host, () => {
        console.log(JSON.stringify({ level: "info", event: "api_started", host: env.host, port: env.port }));
      });

      let shuttingDown = false;
      const shutdown = (signal: string) => {
        if (shuttingDown) return;
        shuttingDown = true;
        console.log(JSON.stringify({ level: "info", event: "api_shutdown_start", signal }));
        const forceTimer = setTimeout(() => {
          console.error(JSON.stringify({ level: "error", event: "api_shutdown_timeout", signal }));
          process.exit(1);
        }, 10_000);
        forceTimer.unref();

        server.close(() => {
          mongoose
            .disconnect()
            .catch((err) => console.error("Error closing MongoDB connection", err))
            .finally(() => process.exit(0));
        });
      };

      process.on("SIGTERM", () => shutdown("SIGTERM"));
      process.on("SIGINT", () => shutdown("SIGINT"));
    })
    .catch((error) => {
      console.error("Failed to start API", error);
      process.exitCode = 1;
    });
}

export default app;
