import { z } from "zod";

export const expectedUpdatedAtSchema = z.string().trim().max(64).optional();

export const CONFLICT_CODE = "CONFLICT_STALE_UPDATE";
export const CONFLICT_MESSAGE =
  "This record was modified by another team member while you were editing. Refresh and review the latest changes before saving.";

export function toIsoTimestamp(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function parseExpectedUpdatedAt(expectedUpdatedAt?: string | null): Date | null {
  if (!expectedUpdatedAt) return null;
  const parsed = new Date(expectedUpdatedAt);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isStaleUpdate(
  currentUpdatedAt: Date | string | null | undefined,
  expectedUpdatedAt?: string | null,
): boolean {
  const expectedDate = parseExpectedUpdatedAt(expectedUpdatedAt);
  if (!expectedDate || !currentUpdatedAt) return false;
  const currentDate = currentUpdatedAt instanceof Date ? currentUpdatedAt : new Date(currentUpdatedAt);
  if (Number.isNaN(currentDate.getTime())) return false;
  return currentDate.getTime() !== expectedDate.getTime();
}

export function conflictResponseBody(latest?: unknown) {
  return {
    code: CONFLICT_CODE,
    message: CONFLICT_MESSAGE,
    ...(latest !== undefined ? { latest } : {}),
  };
}
