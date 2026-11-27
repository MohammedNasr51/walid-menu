import type { NextFunction, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config.ts";
import { User } from "../models.ts";
import type { AuthenticatedRequest } from "../types.ts";

export async function requireAuth(request: AuthenticatedRequest, response: Response, next: NextFunction) {
  try {
    const token = request.cookies.menu_session;
    if (!token) return response.status(401).json({ message: "Authentication required" });

    const payload = jwt.verify(token, env.jwtSecret) as { sub: string };
    const user = await User.findById(payload.sub).lean();
    if (!user) return response.status(401).json({ message: "Session expired" });

    request.user = user as unknown as AuthenticatedRequest["user"];
    next();
  } catch {
    return response.status(401).json({ message: "Invalid session" });
  }
}
