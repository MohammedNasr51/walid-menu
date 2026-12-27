import { Router } from "express";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { recordAudit } from "../audit.ts";
import { env } from "../config.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAuth } from "../middleware/auth.ts";
import { getVisitorIpKey } from "../middleware/rate-limit-ip.ts";
import { requireSameOriginCsrf } from "../middleware/csrf.ts";
import { User } from "../models.ts";
import { resolveUserAccess } from "../permissions.ts";
import type { AuthenticatedRequest } from "../types.ts";

export const authRouter = Router();

const serializeSessionUser = (
  user: Record<string, any>,
  access?: Awaited<ReturnType<typeof resolveUserAccess>>,
) => ({
  _id: user._id ? String(user._id) : undefined,
  name: user.name,
  email: user.email,
  role: user.role,
  customRoleId: access ? access.customRoleId : (user.customRoleId ? String(user.customRoleId) : null),
  customRoleName: access ? access.customRoleName : (user.customRoleName || ""),
  permissions: access ? access.permissions : user.permissions,
  isSuperAdmin: access ? access.isSuperAdmin : Boolean(user.isSuperAdmin),
  mustChangePassword: Boolean(user.mustChangePassword),
});

const issueSessionCookie = (response: any, user: Record<string, any>) => {
  const tokenVersion = typeof user.tokenVersion === "number" ? user.tokenVersion : 0;
  const token = jwt.sign(
    { sub: String(user._id), tv: tokenVersion },
    env.jwtSecret,
    { expiresIn: "24h" },
  );
  response.cookie("menu_session", token, {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.isProduction,
    maxAge: 24 * 3_600_000,
  });
};

const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getVisitorIpKey,
});

const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: process.env.NODE_ENV === "test" ? 1000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getVisitorIpKey,
  message: { message: "Too many password change attempts, please try again later" },
});

authRouter.post("/login", loginLimiter, asyncHandler(async (request, response) => {
  const credentials = z.object({ email: z.string().email(), password: z.string().min(8) }).parse(request.body);
  const user = await User.findOne({ email: credentials.email.toLowerCase() });

  if (!user || !(await bcrypt.compare(credentials.password, user.passwordHash || ""))) {
    console.warn(JSON.stringify({ securityEvent: "auth_login_failed", email: credentials.email.toLowerCase() }));
    response.status(401).json({ message: "Invalid credentials" });
    return;
  }

  if (user.active === false) {
    console.warn(JSON.stringify({ securityEvent: "auth_login_disabled_account", userId: String(user._id) }));
    response.status(403).json({ message: "Account is disabled" });
    return;
  }

  const access = await resolveUserAccess(user as Record<string, any>);
  issueSessionCookie(response, user);
  response.json({ user: serializeSessionUser(user, access) });
}));

authRouter.post("/logout", requireSameOriginCsrf, (_request, response) => response.clearCookie("menu_session", {
  httpOnly: true,
  sameSite: env.cookieSameSite,
  secure: env.isProduction,
}).status(204).end());

authRouter.get("/me", requireAuth, (request: AuthenticatedRequest, response) => {
  response.json({ user: serializeSessionUser(request.user!) });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
}).strict();

authRouter.post("/change-password", requireSameOriginCsrf, changePasswordLimiter, requireAuth, asyncHandler(async (request: AuthenticatedRequest, response) => {
  const parsed = changePasswordSchema.parse(request.body);
  if (parsed.currentPassword === parsed.newPassword) {
    return void response.status(400).json({ message: "New password must differ from current password" });
  }

  const sessionUser = request.user!;
  const userDoc = await User.findById(sessionUser._id);
  if (!userDoc || userDoc.active === false) {
    return void response.status(401).json({ message: "Session expired" });
  }

  const matches = await bcrypt.compare(parsed.currentPassword, userDoc.passwordHash || "");
  if (!matches) {
    return void response.status(400).json({ message: "Current password is incorrect" });
  }

  const previousMustChange = Boolean(userDoc.mustChangePassword);
  const nextTokenVersion = (typeof userDoc.tokenVersion === "number" ? userDoc.tokenVersion : 0) + 1;
  const passwordHash = await bcrypt.hash(parsed.newPassword, 12);

  const updated = await User.findOneAndUpdate(
    { _id: sessionUser._id, tenantId: sessionUser.tenantId },
    {
      $set: {
        passwordHash,
        mustChangePassword: false,
        tokenVersion: nextTokenVersion,
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    return void response.status(404).json({ message: "User not found" });
  }

  await recordAudit({
    user: sessionUser,
    action: "password_change",
    entity: "staff",
    entityId: updated._id,
    summary: `Password changed by ${updated.email || updated.name || "user"}`,
    before: { mustChangePassword: previousMustChange },
    after: { mustChangePassword: false },
  });

  const access = await resolveUserAccess(updated as Record<string, any>);
  issueSessionCookie(response, updated);
  response.json({ user: serializeSessionUser(updated, access) });
}));
