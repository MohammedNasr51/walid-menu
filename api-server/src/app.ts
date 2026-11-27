import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config.ts";
import { errorHandler } from "./middleware/error-handler.ts";
import { authRouter } from "./routes/auth.routes.ts";
import { dashboardRouter } from "./routes/dashboard.routes.ts";
import { publicRouter } from "./routes/public.routes.ts";

const app = express();

app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: env.clientOrigins, credentials: true }));
app.use(express.json({ limit: "3mb" }));
app.use(cookieParser());

app.get("/api/health", (_request, response) => response.json({ ok: true }));
app.use("/api/auth", authRouter);
app.use("/api/public", publicRouter);
app.use("/api/dashboard", dashboardRouter);
app.use(errorHandler);

export default app;
