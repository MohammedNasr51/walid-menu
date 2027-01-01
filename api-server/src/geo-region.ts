import type { Request } from "express";

/**
 * Target regional center: El-Manzalah, Dakahlia Governorate, Egypt.
 * Includes Manzalah and neighboring cities across Dakahlia, Damietta,
 * Port Said, and northern Sharqia within a 75 km radius.
 */
export const MANZALAH_COORDS = {
  lat: 31.1581,
  lon: 31.9369,
} as const;

export const LOCAL_REGION_RADIUS_KM = 75;

const ALLOWED_REGION_TOKENS = new Set([
  "dakahlia",
  "ad daqahliyah",
  "daqahlia",
  "daqahliyah",
  "al daqahliyah",
  "dk",
  "damietta",
  "dumyat",
  "domiat",
  "dt",
  "port said",
  "bur said",
  "pts",
]);

const ALLOWED_CITY_TOKENS = new Set([
  "manzala",
  "manzalah",
  "al manzilah",
  "al manzalah",
  "el manzala",
  "el manzalah",
  "matareya",
  "matariya",
  "al matariyah",
  "el matareya",
  "gamaliya",
  "gamalia",
  "al jamaliyah",
  "el gamaliya",
  "mit salsil",
  "mit salseel",
  "dikirnis",
  "dekernes",
  "dikernes",
  "mansoura",
  "mansura",
  "al mansurah",
  "al mansura",
  "el mansoura",
  "talkha",
  "sherbin",
  "shirbin",
  "belqas",
  "bilqas",
  "minyat an nasr",
  "minyat al nasr",
  "menyat el nasr",
  "bani ubayd",
  "bani ebeid",
  "beni ebeid",
  "faraskur",
  "fariskur",
  "zarqa",
  "az zarqa",
  "el zarqa",
  "damietta",
  "dumyat",
  "domiat",
  "new damietta",
  "ras el bar",
  "ras al bar",
  "kafr saad",
  "kafr el battikh",
  "port said",
  "bur said",
  "port fouad",
  "bur fuad",
  "husseiniya",
  "al husayniyah",
  "el husseiniya",
  "faqus",
  "faqous",
  "san al hagar",
  "san el hagar",
  "abu kebir",
  "abu kabir",
  "aga",
  "sinbillawin",
  "as sinbillawayn",
  "el sinbillawin",
  "nabaruh",
  "nabaroh",
  "timayy al amdid",
  "tama al amdid",
  "mit ghamr",
  "kafr el sheikh",
]);

function readHeader(request: Request, name: string): string {
  const raw = request.headers[name.toLowerCase()];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" ? value.trim() : "";
}

function normalizeGeoToken(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['`’_-]+/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export type VisitorRegionClassification = {
  isLocal: boolean;
  reason: "coordinates" | "city_region" | "country" | "no_headers";
  country?: string;
  region?: string;
  city?: string;
  distanceKm?: number;
};

/**
 * Classifies whether an incoming analytics request originates from
 * El-Manzalah, Dakahlia, Egypt or neighboring cities (~75 km).
 *
 * Uses Cloudflare Managed Transform / edge headers (cf-ipcountry, cf-region,
 * cf-ipcity, cf-iplatitude, cf-iplongitude) with Vercel header fallback.
 */
export function classifyVisitorRegion(request: Request): VisitorRegionClassification {
  const country = (
    readHeader(request, "cf-ipcountry") ||
    readHeader(request, "x-vercel-ip-country")
  ).toUpperCase();

  const region =
    readHeader(request, "cf-region") ||
    readHeader(request, "cf-region-code") ||
    readHeader(request, "x-vercel-ip-country-region");

  const city =
    readHeader(request, "cf-ipcity") ||
    readHeader(request, "x-vercel-ip-city");

  const rawLat =
    readHeader(request, "cf-iplatitude") ||
    readHeader(request, "x-vercel-ip-latitude");
  const rawLon =
    readHeader(request, "cf-iplongitude") ||
    readHeader(request, "x-vercel-ip-longitude");

  // 1. Reject non-Egypt traffic immediately when country header is present
  if (country && country !== "EG" && country !== "XX" && country !== "T1") {
    return { isLocal: false, reason: "country", country, region, city };
  }
  if (country === "T1") {
    // Tor exit node
    return { isLocal: false, reason: "country", country, region, city };
  }

  // 2. Most accurate check: Haversine distance from El-Manzalah when lat/lon headers are available
  if (rawLat && rawLon) {
    const lat = Number(rawLat);
    const lon = Number(rawLon);
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      const distanceKm = Math.round(haversineDistanceKm(lat, lon, MANZALAH_COORDS.lat, MANZALAH_COORDS.lon) * 10) / 10;
      return {
        isLocal: distanceKm <= LOCAL_REGION_RADIUS_KM,
        reason: "coordinates",
        country: country || undefined,
        region: region || undefined,
        city: city || undefined,
        distanceKm,
      };
    }
  }

  // 3. City / Region header check
  if (city || region) {
    const normCity = normalizeGeoToken(city);
    const normRegion = normalizeGeoToken(region);
    const isLocal =
      (Boolean(normCity) && ALLOWED_CITY_TOKENS.has(normCity)) ||
      (Boolean(normRegion) && ALLOWED_REGION_TOKENS.has(normRegion));
    return {
      isLocal,
      reason: "city_region",
      country: country || undefined,
      region: region || undefined,
      city: city || undefined,
    };
  }

  // 4. Local development / tests without geo headers, or EG without city/coord headers
  return {
    isLocal: true,
    reason: country ? "country" : "no_headers",
    country: country || undefined,
  };
}
