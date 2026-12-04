import type { NextFunction, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config.ts";
import { User } from "../models.ts";
import {
  hasSectionPermission,
  isSuperAdminRole,
  resolveUserAccess,
  type SectionKey,
} from "../permissions.ts";
import type { AuthenticatedRequest } from "../types.ts";

const cookieClearOptions = () => ({
  httpOnly: true,
  sameSite: env.cookieSameSite,
  secure: env.isProduction,
});

export async function requireAuth(request: AuthenticatedRequest, response: Response, next: NextFunction) {
  try {
    const token = request.cookies.menu_session;
    if (!token) return response.status(401).json({ message: "Authentication required" });

    const payload = jwt.verify(token, env.jwtSecret) as { sub: string; tv?: number };
    const user = await User.findById(payload.sub).lean();
    if (!user) return response.status(401).json({ message: "Session expired" });

    if (user.active === false) {
      response.clearCookie("menu_session", cookieClearOptions());
      return response.status(401).json({ message: "Account is disabled" });
    }

    const expectedVersion = typeof user.tokenVersion === "number" ? user.tokenVersion : 0;
    const tokenVersion = typeof payload.tv === "number" ? payload.tv : 0;
    if (tokenVersion !== expectedVersion) {
      response.clearCookie("menu_session", cookieClearOptions());
      return response.status(401).json({ message: "Session expired" });
    }

    const access = await resolveUserAccess(user as Record<string, any>);
    request.user = {
      ...(user as Record<string, any>),
      ...access,
    } as unknown as AuthenticatedRequest["user"];
    next();
  } catch {
    return response.status(401).json({ message: "Invalid session" });
  }
}

export function requirePasswordReady(request: AuthenticatedRequest, response: Response, next: NextFunction) {
  if (request.user?.mustChangePassword) {
    return void response.status(403).json({
      message: "Password change required before accessing the dashboard",
      code: "PASSWORD_CHANGE_REQUIRED",
    });
  }
  next();
}

export function requireOwner(request: AuthenticatedRequest, response: Response, next: NextFunction) {
  if (!isSuperAdminRole(request.user?.role)) {
    return void response.status(403).json({ message: "Owner permission required" });
  }
  next();
}

export function requirePermission(section: SectionKey, level: "view" | "edit" = "view") {
  return (request: AuthenticatedRequest, response: Response, next: NextFunction) => {
    if (!hasSectionPermission(request.user, section, level)) {
      return void response.status(403).json({
        message: "You do not have permission for this section",
        code: "PERMISSION_DENIED",
        section,
        required: level,
      });
    }
    next();
  };
}

export function requireAnyPermission(checks: Array<[SectionKey, "view" | "edit"]>) {
  return (request: AuthenticatedRequest, response: Response, next: NextFunction) => {
    const allowed = checks.some(([section, level]) =>
      hasSectionPermission(request.user, section, level),
    );
    if (!allowed) {
      return void response.status(403).json({
        message: "You do not have permission for this section",
        code: "PERMISSION_DENIED",
      });
    }
    next();
  };
}
