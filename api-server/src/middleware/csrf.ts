import type { NextFunction, Request, Response } from "express";
import { env } from "../config.ts";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getAllowedOrigins(): Set<string> {
  return new Set(
    env.clientOrigins
      .map((origin) => origin.trim().replace(/\/+$/, "").toLowerCase())
      .filter(Boolean),
  );
}

function extractHeaderOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Protects cookie-authenticated state-changing endpoints against CSRF (OWASP A01):
 * - Rejects any request carrying a disallowed Origin or Referer header.
 * - In production (where cookies use SameSite=None across Vercel -> Deno Deploy),
 *   requires the custom `X-Requested-With` header, forcing a CORS preflight and
 *   blocking cross-site simple requests (forms, text/plain fetch, etc.).
 */
export function requireSameOriginCsrf(request: Request, response: Response, next: NextFunction) {
  if (!STATE_CHANGING_METHODS.has(request.method.toUpperCase())) {
    return next();
  }

  const allowedOrigins = getAllowedOrigins();
  const originHeader = typeof request.headers.origin === "string" ? request.headers.origin.trim() : "";
  const refererHeader = typeof request.headers.referer === "string" ? request.headers.referer.trim() : "";

  if (originHeader) {
    const normalizedOrigin = extractHeaderOrigin(originHeader);
    if (!normalizedOrigin || !allowedOrigins.has(normalizedOrigin)) {
      console.warn(
        JSON.stringify({
          securityEvent: "csrf_origin_blocked",
          method: request.method,
          path: request.originalUrl,
          origin: originHeader.slice(0, 120),
        }),
      );
      return void response.status(403).json({ message: "Cross-site request blocked" });
    }
  } else if (refererHeader) {
    const normalizedReferer = extractHeaderOrigin(refererHeader);
    if (!normalizedReferer || !allowedOrigins.has(normalizedReferer)) {
      console.warn(
        JSON.stringify({
          securityEvent: "csrf_referer_blocked",
          method: request.method,
          path: request.originalUrl,
        }),
      );
      return void response.status(403).json({ message: "Cross-site request blocked" });
    }
  }

  if (env.isProduction) {
    const requestedWith = String(request.headers["x-requested-with"] || "").trim();
    if (!requestedWith) {
      console.warn(
        JSON.stringify({
          securityEvent: "csrf_missing_header_blocked",
          method: request.method,
          path: request.originalUrl,
        }),
      );
      return void response.status(403).json({ message: "Missing required security header" });
    }
  }

  next();
}
