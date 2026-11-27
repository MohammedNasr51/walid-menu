import { Router } from "express";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAuth } from "../middleware/auth.ts";
import { User } from "../models.ts";
import type { AuthenticatedRequest } from "../types.ts";

export const authRouter = Router();

authRouter.post("/login", rateLimit({ windowMs: 15 * 60_000, limit: 10 }), asyncHandler(async (request, response) => {
  const credentials = z.object({ email: z.string().email(), password: z.string().min(8) }).parse(request.body);
  const user = await User.findOne({ email: credentials.email.toLowerCase() });

  if (!user || !(await bcrypt.compare(credentials.password, user.passwordHash || ""))) {
    response.status(401).json({ message: "Invalid credentials" });
    return;
  }

  const token = jwt.sign({ sub: user._id.toString() }, env.jwtSecret, { expiresIn: "8h" });
  response.cookie("menu_session", token, {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.isProduction,
    maxAge: 8 * 3_600_000,
  }).json({ user: { name: user.name, email: user.email, role: user.role } });
}));

authRouter.post("/logout", (_request, response) => response.clearCookie("menu_session", {
  httpOnly: true,
  sameSite: env.cookieSameSite,
  secure: env.isProduction,
}).status(204).end());

authRouter.get("/me", requireAuth, (request: AuthenticatedRequest, response) => {
  const user = request.user!;
  response.json({ user: { name: user.name, email: user.email, role: user.role } });
});
