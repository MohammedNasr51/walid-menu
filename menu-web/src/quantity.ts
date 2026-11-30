export type SalesUnit = "piece" | "kg";

export function isValidQuantity(value: number, unit: SalesUnit): boolean {
  if (!Number.isFinite(value) || value <= 0 || value > 1000) return false;
  return unit === "piece"
    ? Number.isInteger(value)
    : Math.abs(value * 100 - Math.round(value * 100)) < 1e-8;
}

export function changeQuantity(current: number, direction: -1 | 1, unit: SalesUnit): number {
  const step = unit === "kg" ? 0.1 : 1;
  const minimum = unit === "kg" ? 0.01 : 1;
  return Math.min(1000, Math.max(minimum, Math.round((current + direction * step) * 100) / 100));
}
