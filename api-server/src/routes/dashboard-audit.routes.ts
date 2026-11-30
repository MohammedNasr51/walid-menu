import { Router } from "express";
import { z } from "zod";
import { entityQueryAliases, normalizeAuditEntity, sanitizeAuditValue } from "../audit.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAuth, requireOwner, requirePasswordReady } from "../middleware/auth.ts";
import { AuditLog, User } from "../models.ts";
import type { AuthenticatedRequest } from "../types.ts";

const auditQuerySchema = z.object({
  entity: z.string().trim().min(1).max(40).optional(),
  action: z.string().trim().min(1).max(40).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const dashboardAuditRouter = Router();
dashboardAuditRouter.use("/audit-logs", requireAuth, requirePasswordReady, requireOwner);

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

  const rawLogs = await AuditLog.find(filter)
    .sort({ createdAt: -1 })
    .limit(query.limit)
    .lean();

  const missingActorIds = Array.from(
    new Set(
      rawLogs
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

  const logs = rawLogs.map((log: any) => {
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

  response.json({ logs });
}));
