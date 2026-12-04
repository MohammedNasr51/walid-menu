import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config.ts";
import { requireSameOriginCsrf } from "./middleware/csrf.ts";
import { errorHandler } from "./middleware/error-handler.ts";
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

app.set("trust proxy", 1);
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

app.get("/api/health", (_request, response) => response.json({ ok: true }));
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
