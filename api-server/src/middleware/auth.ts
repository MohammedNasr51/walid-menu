import type { NextFunction, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config.ts";
import { User } from "../models.ts";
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

    request.user = user as unknown as AuthenticatedRequest["user"];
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
  if (request.user?.role !== "owner") {
    return void response.status(403).json({ message: "Owner permission required" });
  }
  next();
}
