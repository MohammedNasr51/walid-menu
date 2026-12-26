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
    .then(() => app.listen(env.port, () => console.log(`API http://localhost:${env.port}`)))
    .catch((error) => {
      console.error("Failed to start API", error);
      process.exitCode = 1;
    });
}

export default app;
