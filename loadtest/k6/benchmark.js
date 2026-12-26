import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const BASE_URL = (__ENV.API_BASE_URL || "http://127.0.0.1:4000").replace(/\/+$/, "");
const FIXTURES_PATH = __ENV.FIXTURES_PATH || "/workspace/loadtest/fixtures.json";
const OWNER_PASSWORD = __ENV.LOADTEST_OWNER_PASSWORD || "";
const DASHBOARD_ORIGIN = __ENV.DASHBOARD_ORIGIN || "https://loadtest-dashboard.example.invalid";
const BENCHMARK_MODE = __ENV.BENCHMARK_MODE || "warm_single"; // warm_single | cold_cache | burst | sustained
const TARGET_VUS = Number.parseInt(__ENV.TARGET_VUS || "50", 10);
const WARMUP_SECONDS = Number.parseInt(__ENV.WARMUP_SECONDS || "60", 10);
const STEADY_SECONDS = Number.parseInt(__ENV.STEADY_SECONDS || "120", 10);
const SUMMARY_OUT = __ENV.K6_SUMMARY_OUT || "k6-summary.json";

const fixtures = JSON.parse(open(FIXTURES_PATH));

// Custom metrics separating menu reads, dashboard operations, public writes, 429s, and unexpected errors
const menuReadDuration = new Trend("menu_read_duration", true);
const dashboardOpDuration = new Trend("dashboard_op_duration", true);
const publicWriteDuration = new Trend("public_write_duration", true);
const rateLimited429 = new Counter("rate_limited_429");
const unexpectedErrors = new Counter("unexpected_errors");
const successfulRequests = new Counter("successful_requests");
const unexpectedErrorRate = new Rate("unexpected_error_rate");
const cacheInvalidations = new Counter("cache_invalidations");

function buildScenarios() {
  if (BENCHMARK_MODE === "cold_cache") {
    return {
      cold_traffic: {
        executor: "ramping-vus",
        startVUs: Math.max(1, Math.floor(TARGET_VUS / 4)),
        stages: [
          { duration: `${WARMUP_SECONDS}s`, target: TARGET_VUS },
          { duration: `${STEADY_SECONDS}s`, target: TARGET_VUS },
          { duration: "10s", target: 0 },
        ],
        gracefulRampDown: "10s",
        exec: "mixedWorkload",
      },
      cache_invalidator: {
        executor: "constant-vus",
        vus: 1,
        duration: `${WARMUP_SECONDS + STEADY_SECONDS}s`,
        exec: "invalidateCacheLoop",
      },
    };
  }

  if (BENCHMARK_MODE === "burst") {
    return {
      burst_traffic: {
        executor: "ramping-vus",
        startVUs: 10,
        stages: [
          { duration: "15s", target: TARGET_VUS },
          { duration: `${STEADY_SECONDS}s`, target: TARGET_VUS },
          { duration: "15s", target: 0 },
        ],
        gracefulRampDown: "10s",
        exec: "mixedWorkload",
      },
    };
  }

  // warm_single or sustained
  return {
    steady_traffic: {
      executor: "ramping-vus",
      startVUs: Math.max(1, Math.floor(TARGET_VUS / 4)),
      stages: [
        { duration: `${WARMUP_SECONDS}s`, target: TARGET_VUS },
        { duration: `${STEADY_SECONDS}s`, target: TARGET_VUS },
        { duration: "10s", target: 0 },
      ],
      gracefulRampDown: "10s",
      exec: "mixedWorkload",
    },
  };
}

export const options = {
  scenarios: buildScenarios(),
  discardResponseBodies: true,
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"],
  thresholds: {
    // Soft reporting thresholds (abortOnFail: false so artifacts are always collected)
    menu_read_duration: [{ threshold: "p(95)<500", abortOnFail: false }],
    dashboard_op_duration: [{ threshold: "p(95)<1000", abortOnFail: false }],
    unexpected_error_rate: [{ threshold: "rate<0.01", abortOnFail: false }],
  },
};

function extractSessionCookie(res) {
  const setCookie = res.headers["Set-Cookie"] || res.headers["set-cookie"] || "";
  const raw = Array.isArray(setCookie) ? setCookie.join("; ") : String(setCookie);
  const match = raw.match(/menu_session=([^;]+)/);
  return match ? match[1] : null;
}

export function setup() {
  // 1. Health check before starting load
  const healthRes = http.get(`${BASE_URL}/api/health`, { tags: { name: "health" } });
  if (healthRes.status !== 200) {
    throw new Error(`Health check failed before benchmark: status=${healthRes.status}`);
  }

  // 2. Single login for dashboard session cookie (respects login rate limit of 20/15m)
  const loginRes = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: fixtures.ownerEmail, password: OWNER_PASSWORD }),
    {
      headers: {
        "Content-Type": "application/json",
        Origin: DASHBOARD_ORIGIN,
      },
      tags: { name: "auth_login" },
    },
  );
  if (loginRes.status !== 200) {
    throw new Error(`Synthetic owner login failed: status=${loginRes.status}`);
  }
  const sessionToken = extractSessionCookie(loginRes);
  if (!sessionToken) {
    throw new Error("Login succeeded but menu_session cookie was not returned");
  }

  // 3. Prime warm cache once (for warm_single/burst/sustained modes)
  if (BENCHMARK_MODE !== "cold_cache") {
    http.get(`${BASE_URL}/api/public/${fixtures.tenantSlug}/menu`, {
      headers: { "Accept-Encoding": "gzip" },
      tags: { name: "cache_prime" },
    });
  }

  return { sessionToken };
}

function vuClientIp() {
  // Deterministic RFC 5737 TEST-NET-2/3 IP per VU so distinct virtual customers
  // do not collapse into a single IP under express-rate-limit (trust proxy = 1).
  const a = 198;
  const b = 51;
  const c = 100 + Math.floor((__VU - 1) / 250);
  const d = ((__VU - 1) % 250) + 1;
  return `${a}.${b}.${c}.${d}`;
}

function recordOutcome(res, expectedStatuses, trendMetric) {
  if (res.status === 429) {
    rateLimited429.add(1);
    // Do NOT count 429 as successful capacity; track separately from unexpected errors.
    unexpectedErrorRate.add(false);
    return;
  }

  const ok = expectedStatuses.includes(res.status);
  if (ok) {
    successfulRequests.add(1);
    unexpectedErrorRate.add(false);
    if (trendMetric) {
      trendMetric.add(res.timings.duration);
    }
  } else {
    unexpectedErrors.add(1);
    unexpectedErrorRate.add(true);
  }
}

export function mixedWorkload(data) {
  const slug = fixtures.tenantSlug;
  const ip = vuClientIp();
  const r = Math.random();

  if (r < 0.55) {
    // 55%: Public full menu read (compressed)
    const res = http.get(`${BASE_URL}/api/public/${slug}/menu`, {
      headers: {
        "Accept-Encoding": "gzip",
        "X-Forwarded-For": ip,
      },
      tags: { endpoint: "public_menu", category: "menu_read" },
    });
    recordOutcome(res, [200, 304], menuReadDuration);
    check(res, { "public menu 200": (x) => x.status === 200 || x.status === 304 });
  } else if (r < 0.65) {
    // 10%: Public active offers read
    const res = http.get(`${BASE_URL}/api/public/${slug}/offers`, {
      headers: {
        "Accept-Encoding": "gzip",
        "X-Forwarded-For": ip,
      },
      tags: { endpoint: "public_offers", category: "menu_read" },
    });
    recordOutcome(res, [200], menuReadDuration);
  } else if (r < 0.70) {
    // 5%: Public tenant summary read
    const res = http.get(`${BASE_URL}/api/public/${slug}`, {
      headers: {
        "Accept-Encoding": "gzip",
        "X-Forwarded-For": ip,
      },
      tags: { endpoint: "public_tenant", category: "menu_read" },
    });
    recordOutcome(res, [200], menuReadDuration);
  } else if (r < 0.82) {
    // 12%: Public analytics event (bounded upsert $inc)
    const productIds = fixtures.sampleProductIds;
    const isProductView = Math.random() < 0.6 && productIds.length > 0;
    const payload = isProductView
      ? {
          type: "product_view",
          productId: productIds[(__VU + __ITER) % productIds.length],
          locale: "ar",
        }
      : { type: "menu_view", locale: "ar" };

    const res = http.post(`${BASE_URL}/api/public/${slug}/events`, JSON.stringify(payload), {
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": ip,
      },
      tags: { endpoint: "public_events", category: "public_write" },
    });
    recordOutcome(res, [202], publicWriteDuration);
  } else if (r < 0.85) {
    // 3%: Public order checkout (bounded pool of 3 attemptIds per VU => max 3 docs/VU + idempotent replays)
    const productIds = fixtures.sampleProductIds;
    const productId = productIds[(__VU + __ITER) % productIds.length];
    const slot = __ITER % 3;
    const payload = {
      attemptId: `loadtest-order-${__VU}-${slot}`,
      locale: "ar",
      items: [{ productId, quantity: 1, choices: [], note: "" }],
      customer: {
        orderType: "delivery",
        name: "أحمد اختبار",
        phone: "01012345678",
        address: "شارع الاختبار عمارة 12 الدور 3",
      },
      orderNote: "[LOADTEST] Synthetic checkout benchmark",
    };

    const res = http.post(`${BASE_URL}/api/public/${slug}/orders`, JSON.stringify(payload), {
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": ip,
      },
      tags: { endpoint: "public_orders", category: "public_write" },
    });
    recordOutcome(res, [200, 201], publicWriteDuration);
  } else {
    // 15%: Authenticated dashboard reads (explicit Cookie header to preserve Secure flag in prod over HTTP)
    const authHeaders = {
      Cookie: `menu_session=${data.sessionToken}`,
      "Accept-Encoding": "gzip",
      Origin: DASHBOARD_ORIGIN,
      "X-Forwarded-For": ip,
    };
    const d = Math.random();
    let url = `${BASE_URL}/api/dashboard/overview`;
    let endpoint = "dashboard_overview";
    if (d < 0.27) {
      url = `${BASE_URL}/api/dashboard/overview`;
      endpoint = "dashboard_overview";
    } else if (d < 0.54) {
      url = `${BASE_URL}/api/dashboard/products?page=1&limit=25`;
      endpoint = "dashboard_products";
    } else if (d < 0.74) {
      url = `${BASE_URL}/api/dashboard/orders?limit=50`;
      endpoint = "dashboard_orders";
    } else if (d < 0.87) {
      url = `${BASE_URL}/api/dashboard/analytics`;
      endpoint = "dashboard_analytics";
    } else {
      url = `${BASE_URL}/api/dashboard/notifications`;
      endpoint = "dashboard_notifications";
    }

    const res = http.get(url, {
      headers: authHeaders,
      tags: { endpoint, category: "dashboard_read" },
    });
    recordOutcome(res, [200], dashboardOpDuration);
  }

  // Realistic think time: 1.0s to 3.0s (mean 2.0s)
  sleep(1 + Math.random() * 2);
}

export function invalidateCacheLoop(data) {
  // Representative safe bounded dashboard write: PATCH single synthetic product every 5s.
  // Bumps MenuPublication.cacheVersion and clears in-memory menuCache, forcing cold rebuilds.
  const res = http.patch(
    `${BASE_URL}/api/dashboard/products/${fixtures.mutableProductId}`,
    JSON.stringify({
      description: {
        ar: `تحديث اختبار أداء ${__ITER}`,
        en: `Loadtest cache-bust update ${__ITER}`,
      },
    }),
    {
      headers: {
        "Content-Type": "application/json",
        Cookie: `menu_session=${data.sessionToken}`,
        Origin: DASHBOARD_ORIGIN,
        "X-Requested-With": "XMLHttpRequest",
      },
      tags: { endpoint: "dashboard_product_patch", category: "dashboard_write" },
    },
  );
  recordOutcome(res, [200], dashboardOpDuration);
  if (res.status === 200) {
    cacheInvalidations.add(1);
  }
  sleep(5);
}

export function handleSummary(data) {
  const safeSummary = {
    mode: BENCHMARK_MODE,
    targetVUs: TARGET_VUS,
    warmupSeconds: WARMUP_SECONDS,
    steadySeconds: STEADY_SECONDS,
    metrics: {
      http_reqs: data.metrics.http_reqs?.values || {},
      http_req_duration: data.metrics.http_req_duration?.values || {},
      http_req_failed: data.metrics.http_req_failed?.values || {},
      menu_read_duration: data.metrics.menu_read_duration?.values || {},
      dashboard_op_duration: data.metrics.dashboard_op_duration?.values || {},
      public_write_duration: data.metrics.public_write_duration?.values || {},
      successful_requests: data.metrics.successful_requests?.values || {},
      rate_limited_429: data.metrics.rate_limited_429?.values || {},
      unexpected_errors: data.metrics.unexpected_errors?.values || {},
      unexpected_error_rate: data.metrics.unexpected_error_rate?.values || {},
      cache_invalidations: data.metrics.cache_invalidations?.values || {},
      dropped_iterations: data.metrics.dropped_iterations?.values || {},
      vus_max: data.metrics.vus_max?.values || {},
      iterations: data.metrics.iterations?.values || {},
    },
  };

  return {
    [SUMMARY_OUT]: JSON.stringify(safeSummary, null, 2),
  };
}
