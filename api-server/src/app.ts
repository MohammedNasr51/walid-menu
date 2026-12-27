import { gzip } from "node:zlib";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config.ts";
import { requireSameOriginCsrf } from "./middleware/csrf.ts";
import { errorHandler } from "./middleware/error-handler.ts";
import { getVisitorIpKey } from "./middleware/rate-limit-ip.ts";
import { authRouter } from "./routes/auth.routes.ts";
import { dashboardRouter } from "./routes/dashboard.routes.ts";
import { dashboardAuditRouter } from "./routes/dashboard-audit.routes.ts";
import { dashboardInsightsRouter } from "./routes/dashboard-insights.routes.ts";
import { dashboardOfferRouter } from "./routes/dashboard-offer.routes.ts";
import { dashboardOrderRouter } from "./routes/dashboard-order.routes.ts";
import { dashboardRolesRouter } from "./routes/dashboard-roles.routes.ts";
import { dashboardStaffRouter } from "./routes/dashboard-staff.routes.ts";
import { dashboardUploadRouter } from "./routes/dashboard-upload.routes.ts";
import { publicRouter } from "./routes/public.routes.ts";
import { publicInsightsRouter } from "./routes/public-insights.routes.ts";
import { publicOrderRouter } from "./routes/public-order.routes.ts";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", env.trustProxy);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
app.use(
  cors({
    origin: env.clientOrigins,
    credentials: true,
    allowedHeaders: ["Content-Type", "X-Requested-With"],
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use((request, response, next) => {
  const acceptEncoding = request.headers["accept-encoding"];
  if (typeof acceptEncoding !== "string" || !/\bgzip\b/i.test(acceptEncoding)) {
    return next();
  }
  const originalJson = response.json.bind(response);
  response.json = ((body: unknown) => {
    if (response.getHeader("Content-Encoding")) {
      return originalJson(body);
    }
    const serialized = JSON.stringify(body);
    if (typeof serialized !== "string" || serialized.length < 1024) {
      return originalJson(body);
    }
    response.vary("Accept-Encoding");
    gzip(Buffer.from(serialized, "utf8"), { level: 6 }, (err, compressed) => {
      if (response.headersSent) return;
      if (err || !compressed) {
        originalJson(body);
        return;
      }
      response.setHeader("Content-Encoding", "gzip");
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.send(compressed);
    });
    return response;
  }) as typeof response.json;
  next();
});

const healthPayload = { ok: true, status: "ok" };
app.get("/health", (_request, response) => response.json(healthPayload));
app.get("/api/health", (_request, response) => response.json(healthPayload));

if (process.env.NODE_ENV !== "test") {
  app.use(
    "/api",
    rateLimit({
      windowMs: 60_000,
      limit: 180,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: getVisitorIpKey,
      message: { message: "Too many requests, please slow down" },
    }),
  );
}
app.use("/api/auth", authRouter);
app.use("/api/public", publicRouter);
app.use("/api/public", publicOrderRouter);
app.use("/api/public", publicInsightsRouter);
app.use("/api/dashboard", requireSameOriginCsrf);
app.use("/api/dashboard", dashboardUploadRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/dashboard", dashboardOrderRouter);
app.use("/api/dashboard", dashboardRolesRouter);
app.use("/api/dashboard", dashboardStaffRouter);
app.use("/api/dashboard", dashboardAuditRouter);
app.use("/api/dashboard", dashboardInsightsRouter);
app.use("/api/dashboard", dashboardOfferRouter);
app.use(errorHandler);

export default app;
