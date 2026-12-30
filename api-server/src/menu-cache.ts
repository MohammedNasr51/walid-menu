import { gzipSync } from "node:zlib";
import mongoose from "mongoose";
import { MenuPublication } from "./models.ts";

export const MENU_CACHE_TTL_MS = 5 * 60_000;
const MAX_MENU_CACHE_ENTRIES = 200;

type MenuCacheEntry = {
  versionKey: string;
  serialized: string;
  gzipped: Buffer;
  etag: string;
  cachedAt: number;
  expiresAt: number;
};

type TenantPublicationCacheEntry = {
  tenant: Record<string, any>;
  publication: Record<string, any> | null;
  versionKey: string | null;
  expiresAt: number;
};

const menuCache = new Map<string, MenuCacheEntry>();
const tenantPublicationBySlug = new Map<string, TenantPublicationCacheEntry>();
const slugByTenantId = new Map<string, string>();

export function getCachedTenantPublication(
  slug: string,
  now = Date.now(),
): { tenant: Record<string, any>; publication: Record<string, any> | null; versionKey: string | null } | null {
  const entry = tenantPublicationBySlug.get(slug);
  if (!entry) return null;
  if (now >= entry.expiresAt) {
    tenantPublicationBySlug.delete(slug);
    return null;
  }
  return { tenant: entry.tenant, publication: entry.publication, versionKey: entry.versionKey };
}

export function setCachedTenantPublication(
  slug: string,
  tenant: Record<string, any>,
  publication: Record<string, any> | null,
  versionKey: string | null,
  ttlMs: number,
  now = Date.now(),
): void {
  if (ttlMs <= 0) return;
  if (!tenantPublicationBySlug.has(slug) && tenantPublicationBySlug.size >= MAX_MENU_CACHE_ENTRIES) {
    const oldestSlug = tenantPublicationBySlug.keys().next().value;
    if (oldestSlug !== undefined) tenantPublicationBySlug.delete(oldestSlug);
  }
  const tenantId = String(tenant._id);
  slugByTenantId.set(tenantId, slug);
  tenantPublicationBySlug.set(slug, {
    tenant,
    publication,
    versionKey,
    expiresAt: now + ttlMs,
  });
}

export function buildMenuVersionKey(
  publication: { version?: unknown; cacheVersion?: unknown; updatedAt?: unknown } | null | undefined,
): string | null {
  if (!publication) return null;
  const version = Number(publication.version ?? 0);
  const cacheVersion = Number(publication.cacheVersion ?? 0);
  const updatedMs = publication.updatedAt
    ? new Date(publication.updatedAt as string | number | Date).getTime()
    : 0;
  return `${version}:${cacheVersion}:${Number.isFinite(updatedMs) ? updatedMs : 0}`;
}

export function getCachedMenu(
  tenantId: string,
  versionKey: string | null,
  now = Date.now(),
): { serialized: string; gzipped: Buffer; etag: string } | null {
  if (!versionKey) return null;
  const entry = menuCache.get(tenantId);
  if (!entry) return null;
  if (entry.versionKey !== versionKey || now >= entry.expiresAt) {
    menuCache.delete(tenantId);
    return null;
  }
  return { serialized: entry.serialized, gzipped: entry.gzipped, etag: entry.etag };
}

export function setCachedMenu(
  tenantId: string,
  versionKey: string | null,
  serialized: string,
  etag: string,
  now = Date.now(),
  gzipped?: Buffer,
  maxAgeMs = MENU_CACHE_TTL_MS,
): void {
  if (!versionKey) return;
  if (!menuCache.has(tenantId) && menuCache.size >= MAX_MENU_CACHE_ENTRIES) {
    const oldestKey = menuCache.keys().next().value;
    if (oldestKey !== undefined) menuCache.delete(oldestKey);
  }
  const compressed = gzipped ?? gzipSync(Buffer.from(serialized, "utf8"), { level: 6 });
  const ttl = Math.max(0, Math.min(MENU_CACHE_TTL_MS, maxAgeMs));
  menuCache.set(tenantId, {
    versionKey,
    serialized,
    gzipped: compressed,
    etag,
    cachedAt: now,
    expiresAt: now + ttl,
  });
}

export function invalidateMenuCache(tenantId: unknown): void {
  if (!tenantId) return;
  const key = String(tenantId);
  menuCache.delete(key);
  const slug = slugByTenantId.get(key);
  if (slug) {
    tenantPublicationBySlug.delete(slug);
    slugByTenantId.delete(key);
  }
}

export function clearAllMenuCache(): void {
  menuCache.clear();
  tenantPublicationBySlug.clear();
  slugByTenantId.clear();
}

export async function bumpMenuCacheVersion(
  tenantId: unknown,
  options?: { catalogChanged?: boolean },
): Promise<void> {
  if (!tenantId) return;
  invalidateMenuCache(tenantId);
  if (mongoose.connection.readyState !== 1) return;
  try {
    const incFields: Record<string, number> = { cacheVersion: 1 };
    if (options?.catalogChanged) {
      incFields.catalogVersion = 1;
    }
    await MenuPublication.updateOne(
      { tenantId },
      {
        $inc: incFields,
        $set: { status: "published", publishedAt: new Date() },
        $setOnInsert: { version: 1 },
      },
      { upsert: true },
    );
  } catch {
    /* Best-effort cross-isolate cache bump; never fail the dashboard write. */
  }
}
