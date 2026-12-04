import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { diffAuditFields, ENTITY_AUDIT_FIELDS, pickAuditFields, recordAudit } from "../audit.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAnyPermission, requireAuth, requireOwner, requirePasswordReady } from "../middleware/auth.ts";
import { Role, User } from "../models.ts";
import { normalizePermissions, SECTION_KEYS } from "../permissions.ts";
import type { AuthenticatedRequest } from "../types.ts";

const permissionLevelSchema = z.enum(["none", "view", "edit"]);

const permissionsInputSchema = z.object(
  Object.fromEntries(SECTION_KEYS.map((key) => [key, permissionLevelSchema.optional()])),
).strict();

const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(200).default(""),
  permissions: permissionsInputSchema.default({}),
}).strict();

const updateRoleSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(200).optional(),
  permissions: permissionsInputSchema.optional(),
}).strict();

const serializeRole = (role: Record<string, any>, assignedCount = 0) => ({
  _id: String(role._id),
  name: role.name || "",
  description: role.description || "",
  permissions: normalizePermissions(role.permissions as Record<string, unknown> | undefined),
  assignedCount,
  createdAt: role.createdAt ?? null,
  updatedAt: role.updatedAt ?? null,
});

export const dashboardRolesRouter = Router();
dashboardRolesRouter.use("/roles", requireAuth, requirePasswordReady);

const getUser = (request: AuthenticatedRequest) => request.user!;

dashboardRolesRouter.get(
  "/roles",
  requireAnyPermission([["staff", "view"]]),
  asyncHandler(async (request: AuthenticatedRequest, response) => {
    const tenantId = getUser(request).tenantId;
    const [roles, staffUsers] = await Promise.all([
      Role.find({ tenantId }).sort({ createdAt: -1 }).lean(),
      User.find({ tenantId, customRoleId: { $ne: null } }).lean(),
    ]);

    const counts = new Map<string, number>();
    for (const member of staffUsers as Array<Record<string, any>>) {
      if (member.customRoleId) {
        const key = String(member.customRoleId);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }

    response.json({
      roles: (roles as Array<Record<string, any>>).map((role) =>
        serializeRole(role, counts.get(String(role._id)) ?? 0),
      ),
    });
  }),
);

dashboardRolesRouter.post(
  "/roles",
  requireOwner,
  asyncHandler(async (request: AuthenticatedRequest, response) => {
    const parsed = createRoleSchema.parse(request.body);
    const actor = getUser(request);
    const nameNormalized = parsed.name.toLowerCase();

    const duplicate = await Role.findOne({ tenantId: actor.tenantId, nameNormalized }).lean();
    if (duplicate) {
      return void response.status(409).json({ message: "Role name is already in use" });
    }

    const permissions = normalizePermissions(parsed.permissions as Record<string, unknown>);
    let created: any;
    try {
      created = await Role.create({
        tenantId: actor.tenantId,
        name: parsed.name,
        nameNormalized,
        description: parsed.description,
        permissions,
      });
    } catch (error: any) {
      if (error?.code === 11000) {
        return void response.status(409).json({ message: "Role name is already in use" });
      }
      throw error;
    }

    const plain = typeof created.toObject === "function" ? created.toObject() : created;
    await recordAudit({
      user: actor,
      action: "create",
      entity: "role",
      entityId: created._id,
      summary: `Created role: ${parsed.name}`,
      before: null,
      after: pickAuditFields(plain, ENTITY_AUDIT_FIELDS.role),
    });

    response.status(201).json({ role: serializeRole(plain, 0) });
  }),
);

dashboardRolesRouter.patch(
  "/roles/:id",
  requireOwner,
  asyncHandler(async (request: AuthenticatedRequest, response) => {
    const roleId = String(request.params.id ?? "");
    if (!mongoose.Types.ObjectId.isValid(roleId)) {
      return void response.status(400).json({ message: "Invalid role ID" });
    }

    const parsed = updateRoleSchema.parse(request.body);
    const actor = getUser(request);

    const beforeDoc = await Role.findOne({ _id: roleId, tenantId: actor.tenantId }).lean() as Record<string, any> | null;
    if (!beforeDoc) {
      return void response.status(404).json({ message: "Role not found" });
    }

    const updateSet: Record<string, unknown> = {};
    if (parsed.name !== undefined) {
      const nameNormalized = parsed.name.toLowerCase();
      const duplicate = await Role.findOne({
        tenantId: actor.tenantId,
        nameNormalized,
        _id: { $ne: roleId },
      }).lean();
      if (duplicate) {
        return void response.status(409).json({ message: "Role name is already in use" });
      }
      updateSet.name = parsed.name;
      updateSet.nameNormalized = nameNormalized;
    }
    if (parsed.description !== undefined) {
      updateSet.description = parsed.description;
    }
    if (parsed.permissions !== undefined) {
      updateSet.permissions = normalizePermissions({
        ...(beforeDoc.permissions as Record<string, unknown> | undefined),
        ...(parsed.permissions as Record<string, unknown>),
      });
    }

    let updated: any;
    try {
      updated = await Role.findOneAndUpdate(
        { _id: roleId, tenantId: actor.tenantId },
        { $set: updateSet },
        { new: true, runValidators: true },
      ).lean();
    } catch (error: any) {
      if (error?.code === 11000) {
        return void response.status(409).json({ message: "Role name is already in use" });
      }
      throw error;
    }

    if (!updated) {
      return void response.status(404).json({ message: "Role not found" });
    }

    if (parsed.name !== undefined && parsed.name !== beforeDoc.name) {
      await User.updateMany(
        { tenantId: actor.tenantId, customRoleId: roleId },
        { $set: { customRoleName: parsed.name } },
      );
    }

    const assignedCount = await User.countDocuments({ tenantId: actor.tenantId, customRoleId: roleId });
    const diff = diffAuditFields(beforeDoc, updated, ENTITY_AUDIT_FIELDS.role);
    await recordAudit({
      user: actor,
      action: "update",
      entity: "role",
      entityId: updated._id,
      summary: `Updated role: ${updated.name}`,
      before: diff.before,
      after: diff.after,
    });

    response.json({ role: serializeRole(updated, assignedCount) });
  }),
);

dashboardRolesRouter.delete(
  "/roles/:id",
  requireOwner,
  asyncHandler(async (request: AuthenticatedRequest, response) => {
    const roleId = String(request.params.id ?? "");
    if (!mongoose.Types.ObjectId.isValid(roleId)) {
      return void response.status(400).json({ message: "Invalid role ID" });
    }

    const actor = getUser(request);
    const existing = await Role.findOne({ _id: roleId, tenantId: actor.tenantId }).lean() as Record<string, any> | null;
    if (!existing) {
      return void response.status(404).json({ message: "Role not found" });
    }

    const assignedCount = await User.countDocuments({ tenantId: actor.tenantId, customRoleId: roleId });
    if (assignedCount > 0) {
      return void response.status(409).json({
        message: "Cannot delete role while employees are assigned to it",
      });
    }

    await Role.findOneAndDelete({ _id: roleId, tenantId: actor.tenantId });

    await recordAudit({
      user: actor,
      action: "delete",
      entity: "role",
      entityId: existing._id,
      summary: `Deleted role: ${existing.name}`,
      before: pickAuditFields(existing, ENTITY_AUDIT_FIELDS.role),
      after: null,
    });

    response.status(204).end();
  }),
);
