import { Router } from "express";
import { z } from "zod";
import { entityQueryAliases, normalizeAuditEntity, sanitizeAuditValue } from "../audit.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAuth, requirePasswordReady, requirePermission } from "../middleware/auth.ts";
import { AuditLog, User } from "../models.ts";
import type { AuthenticatedRequest } from "../types.ts";
import { toUtcBucketDate } from "./public-insights.routes.ts";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const auditQuerySchema = z.object({
  entity: z.string().trim().min(1).max(40).optional(),
  action: z.string().trim().min(1).max(40).optional(),
  role: z.string().trim().min(1).max(60).optional(),
  from: z.string().regex(DATE_REGEX, "Invalid 'from' date; expected YYYY-MM-DD").optional(),
  to: z.string().regex(DATE_REGEX, "Invalid 'to' date; expected YYYY-MM-DD").optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  skip: z.coerce.number().int().min(0).max(50_000).default(0),
});

function parseUtcDateStart(dateStr: string): Date | null {
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || toUtcBucketDate(date) !== dateStr) return null;
  return date;
}

function parseUtcDateEnd(dateStr: string): Date | null {
  const start = parseUtcDateStart(dateStr);
  if (!start) return null;
  return new Date(`${dateStr}T23:59:59.999Z`);
}

export const dashboardAuditRouter = Router();
dashboardAuditRouter.use("/audit-logs", requireAuth, requirePasswordReady, requirePermission("audit_logs", "view"));

dashboardAuditRouter.get("/audit-logs", asyncHandler(async (request: AuthenticatedRequest, response) => {
  const query = auditQuerySchema.parse(request.query);
  const tenantId = request.user!.tenantId;

  const filter: Record<string, unknown> = { tenantId };
  if (query.entity) {
    filter.entity = { $in: entityQueryAliases(query.entity) };
  }
  if (query.action) {
    filter.action = query.action;
  }
  if (query.role) {
    if (query.role === "owner" || query.role === "super-admin") {
      filter.actorRole = query.role;
    } else if (query.role === "editor") {
      filter.actorRole = "editor";
      filter.$or = [{ actorRoleName: "" }, { actorRoleName: { $exists: false } }];
    } else {
      filter.actorRoleName = query.role;
    }
  }
  if (query.from || query.to) {
    const fromDate = query.from ? parseUtcDateStart(query.from) : null;
    const toDate = query.to ? parseUtcDateEnd(query.to) : null;
    if ((query.from && !fromDate) || (query.to && !toDate)) {
      return void response.status(400).json({ message: "Invalid calendar date in range" });
    }
    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
      return void response.status(400).json({ message: "'from' date must be on or before 'to' date" });
    }
    const createdAt: Record<string, Date> = {};
    if (fromDate) createdAt.$gte = fromDate;
    if (toDate) createdAt.$lte = toDate;
    filter.createdAt = createdAt;
  }

  let dbQuery: any = AuditLog.find(filter).sort({ createdAt: -1 });
  if (query.skip > 0 && typeof dbQuery.skip === "function") {
    dbQuery = dbQuery.skip(query.skip);
  }
  dbQuery = dbQuery.limit(query.limit + 1);
  const rawLogs = await dbQuery.lean();

  const hasMore = rawLogs.length > query.limit;
  const pageRawLogs = hasMore ? rawLogs.slice(0, query.limit) : rawLogs;

  const missingActorIds = Array.from(
    new Set(
      pageRawLogs
        .filter((log: any) => log.userId && (!log.actorName || !log.actorEmail))
        .map((log: any) => String(log.userId)),
    ),
  );

  const usersById = new Map<string, Record<string, any>>();
  if (missingActorIds.length > 0) {
    const users = await User.find({
      _id: { $in: missingActorIds },
      tenantId,
    }).lean();
    for (const user of users) {
      usersById.set(String(user._id), user);
    }
  }

  const logs = pageRawLogs.map((log: any) => {
    const fallbackUser = log.userId ? usersById.get(String(log.userId)) : undefined;
    const isLegacy = !log.summary && log.before === undefined && log.after === undefined;
    return {
      _id: String(log._id),
      createdAt: log.createdAt ?? null,
      actor: {
        userId: log.userId ? String(log.userId) : null,
        name: log.actorName || fallbackUser?.name || "",
        email: log.actorEmail || fallbackUser?.email || "",
        role: log.actorRole || fallbackUser?.role || "",
        roleName: log.actorRoleName || fallbackUser?.customRoleName || "",
      },
      action: log.action || "unknown",
      entity: normalizeAuditEntity(log.entity),
      entityId: log.entityId ? String(log.entityId) : null,
      summary: typeof log.summary === "string" ? log.summary : "",
      before: log.before !== undefined ? sanitizeAuditValue(log.before) : null,
      after: log.after !== undefined ? sanitizeAuditValue(log.after) : null,
      metadata: log.metadata !== undefined ? sanitizeAuditValue(log.metadata) : undefined,
      isLegacy,
    };
  });

  response.json({
    logs,
    hasMore,
    nextSkip: hasMore ? query.skip + logs.length : null,
  });
}));
