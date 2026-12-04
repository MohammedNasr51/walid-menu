import crypto from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { z } from "zod";
import { recordAudit } from "../audit.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAuth, requirePasswordReady, requirePermission } from "../middleware/auth.ts";
import { Role, User } from "../models.ts";
import { isSuperAdminRole } from "../permissions.ts";
import type { AuthenticatedRequest } from "../types.ts";

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%^&*";
const ALL = UPPER + LOWER + DIGITS + SYMBOLS;

export function generateTemporaryPassword(length = 14): string {
  const bytes = crypto.randomBytes(length + 8);
  const chars = [
    UPPER[bytes[0] % UPPER.length],
    LOWER[bytes[1] % LOWER.length],
    DIGITS[bytes[2] % DIGITS.length],
    SYMBOLS[bytes[3] % SYMBOLS.length],
  ];
  for (let i = 4; i < length; i += 1) {
    chars.push(ALL[bytes[i] % ALL.length]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = bytes[length + (i % 8)] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

const serializeStaffUser = (user: Record<string, any>, liveRoleName?: string) => ({
  _id: String(user._id),
  name: user.name || "",
  email: user.email || "",
  role: user.role || "editor",
  customRoleId: user.customRoleId ? String(user.customRoleId) : null,
  customRoleName: liveRoleName ?? user.customRoleName ?? "",
  active: user.active !== false,
  mustChangePassword: Boolean(user.mustChangePassword),
  createdAt: user.createdAt ?? null,
  disabledAt: user.disabledAt ?? null,
});

const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  role: z.literal("editor").default("editor"),
  roleId: z.string().trim().nullable().optional(),
}).strict();

const updateStaffStatusSchema = z.object({
  active: z.boolean(),
}).strict();

const updateStaffRoleSchema = z.object({
  roleId: z.string().trim().nullable(),
}).strict();

export const dashboardStaffRouter = Router();
dashboardStaffRouter.use("/staff", requireAuth, requirePasswordReady);

const getUser = (request: AuthenticatedRequest) => request.user!;

dashboardStaffRouter.get("/staff", requirePermission("staff", "view"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const tenantId = getUser(request).tenantId;
  const users = await User.find({ tenantId })
    .sort({ createdAt: -1 })
    .lean();

  const customRoleIds = Array.from(
    new Set(
      (users as Array<Record<string, any>>)
        .map((u) => (u.customRoleId ? String(u.customRoleId) : ""))
        .filter(Boolean),
    ),
  );

  const roleNamesById = new Map<string, string>();
  if (customRoleIds.length > 0) {
    const roles = await Role.find({ _id: { $in: customRoleIds }, tenantId }).lean();
    for (const r of roles as Array<Record<string, any>>) {
      roleNamesById.set(String(r._id), r.name || "");
    }
  }

  response.json({
    users: (users as Array<Record<string, any>>).map((u) =>
      serializeStaffUser(
        u,
        u.customRoleId ? (roleNamesById.get(String(u.customRoleId)) ?? u.customRoleName ?? "") : "",
      ),
    ),
  });
}));

dashboardStaffRouter.post("/staff", requirePermission("staff", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const parsed = createStaffSchema.parse(request.body);
  const actor = getUser(request);
  const email = parsed.email.toLowerCase();

  let assignedRole: Record<string, any> | null = null;
  if (parsed.roleId) {
    if (!mongoose.Types.ObjectId.isValid(parsed.roleId)) {
      return void response.status(400).json({ message: "Selected role not found" });
    }
    assignedRole = await Role.findOne({ _id: parsed.roleId, tenantId: actor.tenantId }).lean();
    if (!assignedRole) {
      return void response.status(400).json({ message: "Selected role not found" });
    }
  }

  const existing = await User.findOne({ email }).lean();
  if (existing) {
    return void response.status(409).json({ message: "Email is already in use" });
  }

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);

  let created: any;
  try {
    created = await User.create({
      tenantId: actor.tenantId,
      name: parsed.name,
      email,
      passwordHash,
      role: "editor",
      customRoleId: assignedRole ? assignedRole._id : null,
      customRoleName: assignedRole ? assignedRole.name : "",
      active: true,
      mustChangePassword: true,
      tokenVersion: 0,
      disabledAt: null,
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      return void response.status(409).json({ message: "Email is already in use" });
    }
    throw error;
  }

  const assignedRoleLabel = assignedRole?.name || "محرر (افتراضي)";
  await recordAudit({
    user: actor,
    action: "create",
    entity: "staff",
    entityId: created._id,
    summary: assignedRole
      ? `Created editor account ${email} with role ${assignedRole.name}`
      : `Created editor account ${email}`,
    before: null,
    after: {
      name: parsed.name,
      email,
      role: "editor",
      customRoleName: assignedRoleLabel,
      active: true,
      mustChangePassword: true,
    },
  });

  response.status(201).json({
    user: serializeStaffUser(created, assignedRole?.name || ""),
    temporaryPassword,
  });
}));

dashboardStaffRouter.patch("/staff/:id/role", requirePermission("staff", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const staffId = String(request.params.id ?? "");
  if (!mongoose.Types.ObjectId.isValid(staffId)) {
    return void response.status(400).json({ message: "Invalid staff user ID" });
  }

  const parsed = updateStaffRoleSchema.parse(request.body);
  const actor = getUser(request);

  const target = await User.findOne({ _id: staffId, tenantId: actor.tenantId }).lean() as Record<string, any> | null;
  if (!target) {
    return void response.status(404).json({ message: "Staff member not found" });
  }

  if (String(target._id) === String(actor._id) || isSuperAdminRole(target.role)) {
    return void response.status(400).json({ message: "Only editor roles can be changed" });
  }

  let nextRole: Record<string, any> | null = null;
  if (parsed.roleId) {
    if (!mongoose.Types.ObjectId.isValid(parsed.roleId)) {
      return void response.status(400).json({ message: "Selected role not found" });
    }
    nextRole = await Role.findOne({ _id: parsed.roleId, tenantId: actor.tenantId }).lean();
    if (!nextRole) {
      return void response.status(400).json({ message: "Selected role not found" });
    }
  }

  const previousRoleName = target.customRoleName || "محرر (افتراضي)";
  const nextRoleName = nextRole ? nextRole.name : "محرر (افتراضي)";

  const updated = await User.findOneAndUpdate(
    { _id: staffId, tenantId: actor.tenantId },
    {
      $set: {
        customRoleId: nextRole ? nextRole._id : null,
        customRoleName: nextRole ? nextRole.name : "",
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    return void response.status(404).json({ message: "Staff member not found" });
  }

  await recordAudit({
    user: actor,
    action: "update",
    entity: "staff",
    entityId: updated._id,
    summary: `Updated role for ${updated.email || updated.name} to ${nextRoleName}`,
    before: { customRoleName: previousRoleName },
    after: { customRoleName: nextRoleName },
  });

  response.json({ user: serializeStaffUser(updated, nextRole?.name || "") });
}));

dashboardStaffRouter.patch("/staff/:id/status", requirePermission("staff", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const staffId = String(request.params.id ?? "");
  if (!mongoose.Types.ObjectId.isValid(staffId)) {
    return void response.status(400).json({ message: "Invalid staff user ID" });
  }

  const parsed = updateStaffStatusSchema.parse(request.body);
  const actor = getUser(request);

  const target = await User.findOne({ _id: staffId, tenantId: actor.tenantId }).lean();
  if (!target) {
    return void response.status(404).json({ message: "Staff member not found" });
  }

  if (String(target._id) === String(actor._id) || target.role !== "editor") {
    return void response.status(400).json({ message: "Only editor accounts can be disabled or re-enabled" });
  }

  const wasActive = target.active !== false;
  const nextTokenVersion = (typeof target.tokenVersion === "number" ? target.tokenVersion : 0) + (parsed.active ? 0 : 1);

  const updated = await User.findOneAndUpdate(
    { _id: staffId, tenantId: actor.tenantId },
    {
      $set: {
        active: parsed.active,
        disabledAt: parsed.active ? null : new Date(),
        tokenVersion: nextTokenVersion,
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    return void response.status(404).json({ message: "Staff member not found" });
  }

  await recordAudit({
    user: actor,
    action: parsed.active ? "enable" : "disable",
    entity: "staff",
    entityId: updated._id,
    summary: `${parsed.active ? "Enabled" : "Disabled"} editor account ${updated.email || updated.name}`,
    before: { active: wasActive },
    after: { active: parsed.active },
  });

  response.json({ user: serializeStaffUser(updated) });
}));

dashboardStaffRouter.post("/staff/:id/reset-password", requirePermission("staff", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const staffId = String(request.params.id ?? "");
  if (!mongoose.Types.ObjectId.isValid(staffId)) {
    return void response.status(400).json({ message: "Invalid staff user ID" });
  }

  const actor = getUser(request);
  const target = await User.findOne({ _id: staffId, tenantId: actor.tenantId }).lean();
  if (!target) {
    return void response.status(404).json({ message: "Staff member not found" });
  }

  if (String(target._id) === String(actor._id) || target.role !== "editor") {
    return void response.status(400).json({ message: "Only editor passwords can be reset by owner" });
  }

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);
  const nextTokenVersion = (typeof target.tokenVersion === "number" ? target.tokenVersion : 0) + 1;

  const updated = await User.findOneAndUpdate(
    { _id: staffId, tenantId: actor.tenantId },
    {
      $set: {
        passwordHash,
        mustChangePassword: true,
        tokenVersion: nextTokenVersion,
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    return void response.status(404).json({ message: "Staff member not found" });
  }

  await recordAudit({
    user: actor,
    action: "password_reset",
    entity: "staff",
    entityId: updated._id,
    summary: `Reset password for editor ${updated.email || updated.name}`,
    before: { mustChangePassword: Boolean(target.mustChangePassword) },
    after: { mustChangePassword: true },
  });

  response.json({
    user: serializeStaffUser(updated),
    temporaryPassword,
  });
}));
