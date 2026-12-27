import type { Request } from "express";

function normalizeIpForRateLimit(rawIp: string): string {
  const trimmed = rawIp.trim().toLowerCase();
  if (!trimmed) return "unknown";

  // Strip IPv4-mapped IPv6 prefix (e.g. ::ffff:203.0.113.5 -> 203.0.113.5)
  if (trimmed.startsWith("::ffff:")) {
    return trimmed.slice(7);
  }

  // Group IPv6 addresses by /64 prefix to prevent single-client subnet rotation
  if (trimmed.includes(":")) {
    const parts = trimmed.split(":");
    return `${parts.slice(0, 4).join(":")}::/64`;
  }

  return trimmed;
}

/**
 * Extracts the real visitor IP behind Cloudflare Tunnel / Cloudflare Workers,
 * falling back to Express's resolved `req.ip` and socket address.
 */
export function getVisitorIpKey(request: Request): string {
  const cfIpHeader = request.headers["cf-connecting-ip"];
  const cfIp = Array.isArray(cfIpHeader) ? cfIpHeader[0] : cfIpHeader;
  if (typeof cfIp === "string" && cfIp.trim()) {
    return normalizeIpForRateLimit(cfIp);
  }
  const fallback = request.ip || request.socket?.remoteAddress || "unknown";
  return normalizeIpForRateLimit(fallback);
}
