# Waleed Digital Menu — Cloud Load Testing Report

> **Execution Status:** **PENDING REMOTE EXECUTION (Inconclusive — No Measurements Recorded Yet)**  
> **Branch:** `chore/cloud-load-testing`  
> **Live Production Impact:** None. No load was sent to Vercel, Deno Deploy, production MongoDB Atlas, or production Cloudflare R2. No Docker containers were run locally and no VPS was purchased.

---

## 1. Executive Summary & VPS Recommendation

- **Recommendation:** **Inconclusive (pending execution of the GitHub Actions benchmark against an isolated disposable MongoDB Atlas cluster).**
- **Exact Execution Blockers:**
  1. **Disposable Test Database Secret (`LOADTEST_MONGODB_URI`) Not Yet Provisioned:** Per safety rules, production credentials must never be used and no paid Atlas tier may be provisioned without owner approval. The owner must create a disposable test Atlas cluster (comparable to the intended production tier) and store its URI in GitHub Actions secret `LOADTEST_MONGODB_URI`.
  2. **GitHub Actions Remote Trigger Access:** `gh` CLI and GitHub API credentials are not available in this local environment, and GitHub requires a `workflow_dispatch` workflow file to be registered on the repository (note: GitHub's `workflow_dispatch` UI/API requires the workflow file on the default branch or a manual trigger after pushing/merging the workflow).
- **Decision Criteria Once Executed:**
  - **Recommend 1 GiB VPS** only if the 1 GiB profile (`768 MiB` API container budget) passes all provisional acceptance criteria at the realistic target load across **both** repeats with headroom (peak RAM `< 80%` of `768 MiB` = `< 614.4 MiB`, `0` OOM kills/restarts, menu read p95 `< 500 ms`, dashboard p95 `< 1000 ms`, unexpected errors `< 1%`).
  - **Recommend 2 GiB VPS** if the 1 GiB profile fails any criterion at target load (or exhibits OOM/memory pressure under cold-cache/burst) and the 2 GiB profile (`1792 MiB` API container budget) passes cleanly across repeats.
  - **Remain Inconclusive** if runner contention, Atlas tier throttling, or non-repeatable variance prevents a clear signal.

---

## 2. Environment, Assumptions, Traffic Mix & Target Load

### 2.1 Verified Backend Architecture (Inspected from Source)
- **API Stack:** Express `5.1.0`, Mongoose `8.15.1`, Zod `3.25.48`, Helmet `8.1.0`, `express-rate-limit` `7.5.0`, `bcryptjs` `3.0.2`, `jsonwebtoken` `9.0.2` (`api-server/package.json`).
- **Production Container Image:** `api-server/Dockerfile` — multi-stage `node:22-slim` Linux build (`npm ci` + `tsc` -> `npm ci --omit=dev` -> `node dist/index.js` as non-root `node` user with `/api/health` Docker healthcheck).
- **Authentication & CSRF:** Cookie-based JWT (`menu_session`, `HttpOnly`, `Secure` in `NODE_ENV=production`, `SameSite=none` default). State-changing `/api/dashboard/*` routes enforce `requireSameOriginCsrf` (`Origin`/`Referer` allowlist in `CLIENT_ORIGINS` + `X-Requested-With` header in production).
- **Compression:** Custom `response.json()` wrapper in `api-server/src/app.ts` uses **synchronous** `zlib.gzipSync(..., { level: 6 })` for JSON payloads `>= 1024` bytes. `GET /api/public/:slug/menu` pre-compresses and caches the gzipped `Buffer`.
- **Caching:** In-memory `Map` (`menuCache`, max 200 tenants, TTL 5 min or next offer transition) keyed by `tenantId` and validated against `MenuPublication` (`version:cacheVersion:updatedAt`). Every dashboard write calls `bumpMenuCacheVersion()`, invalidating the cache.
- **Rate Limits (in-memory `express-rate-limit`, `trust proxy = 1`):**
  - `POST /api/auth/login`: `20 req / 15 min` per IP
  - `POST /api/auth/change-password`: `10 req / 15 min` per IP
  - `POST /api/public/:slug/orders`: `60 req / 15 min` per IP
  - `POST /api/public/:slug/events`: `120 req / 1 min` per IP
  - `POST /api/public/:slug/feedback`: `10 req / 15 min` per IP
  - `POST /api/dashboard/uploads/image`: `40 req / 15 min` per IP
  - Public read routes (`/api/health`, `/api/public/:slug`, `/api/public/:slug/menu`, `/api/public/:slug/offers`) and dashboard read routes have no rate limiter.

### 2.2 VPS RAM Modeling & Explicit Assumptions *(Estimates, Not Full VPS Emulation)*
| Model | Total VPS RAM | Estimated OS + Reverse Proxy Overhead | API Container `--memory` / `--memory-swap` | V8 `--max-old-space-size` | 80% Peak RAM Pass Threshold | Container CPU Limit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **1 GiB VPS** | 1024 MiB | 256 MiB *(estimate)* | 768 MiB (no swap) | 576 MiB | 614.4 MiB | `1.0` vCPU (configurable) |
| **2 GiB VPS** | 2048 MiB | 256 MiB *(estimate)* | 1792 MiB (no swap) | 1408 MiB | 1433.6 MiB | `1.0` vCPU (configurable) |

- **Explicit Caveat:** Container cgroup limits on a GitHub-hosted `ubuntu-latest` runner approximate the API process memory ceiling only. They do **not** emulate a full VPS kernel, reverse proxy TLS handshakes, disk I/O, swap behavior, or netcup VPS CPU/network characteristics.
- **Uploads:** `POST /api/dashboard/uploads/image` (Cloudflare R2) is **excluded** from the load test to avoid writing synthetic media to production R2. Upload capacity is therefore **unmeasured** in this suite.

### 2.3 Synthetic Fixtures & Traffic Mix
- **Synthetic Tenant (`loadtest-patisserie`):** 8 categories, 49 products (48 catalog items across piece/kg units with variants/extras/discounts + 1 dedicated mutable product for safe dashboard `PATCH`), 3 locations, 4 active offers, 40 historical orders, 28 analytics buckets, 25 feedback entries (10 approved for public menu). Seeded via `loadtest/scripts/seed.mjs` and completely deleted via `loadtest/scripts/cleanup.mjs` in `if: always()`.
- **Warm-Cache Mixed Traffic (`loadtest/k6/benchmark.js`, mean think time `2.0s` = `1–3s` uniform):**
  - **70% Public Menu Reads (`menu_read_duration`):** 55% `GET /api/public/:slug/menu` (gzip), 10% `GET /api/public/:slug/offers`, 5% `GET /api/public/:slug`.
  - **15% Public Bounded Writes (`public_write_duration`):** 12% `POST /api/public/:slug/events` (bounded `$inc` upsert on `AnalyticsBucket`), 3% `POST /api/public/:slug/orders` (bounded 3-slot `attemptId` pool per VU; exercises both `201` creation and `200` idempotent replay; tagged `[LOADTEST]` and wiped between runs). Distinct RFC 5737 `X-Forwarded-For` IP per VU simulates distinct customers while keeping production rate limiting active.
  - **15% Authenticated Dashboard Reads (`dashboard_op_duration`):** single `POST /api/auth/login` in `setup()`, reusing `menu_session` cookie across `GET /api/dashboard/overview`, `/products?page=1&limit=25`, `/orders?limit=50`, `/analytics`, `/notifications`.
- **Cold-Cache + Safe Dashboard Write Mode (`cold_cache`, 50 VUs):** Runs the same traffic mix plus a 1-VU background loop executing `PATCH /api/dashboard/products/:mutableProductId` every 5s (with `Origin` and `X-Requested-With` headers), forcing continuous `menuCache` invalidation and full 10-query menu rebuilds.
- **Staged Load & VUs vs. RPS:**
  - Stages: `25, 50, 100, 200` VUs, each with `60s` warm-up + `120s` steady load, repeated **2 times** per RAM profile, plus a `200` VU burst (`15s` ramp + `60s` hold) and optional `100` VU `10m` sustained test.
  - **VUs vs. RPS:** With a `2.0s` average think time, theoretical ceiling RPS is `VUs / (2.0 + avg_response_time_s)` (approx. `~12, ~24, ~45–50, ~85–100` RPS at 25/50/100/200 VUs if latency stays low). Actual **achieved RPS (excluding HTTP 429s)** is reported separately from VUs.

### 2.4 Provisional Acceptance Criteria
- Public menu read `p95 < 500 ms`
- Dashboard operation `p95 < 1000 ms`
- Unexpected error rate `< 1%` (HTTP 429s reported separately and **not** counted as successful capacity)
- `0` OOM kills and `0` container restarts
- Peak container RAM `< 80%` of API container budget (`< 614.4 MiB` for 1 GiB VPS; `< 1433.6 MiB` for 2 GiB VPS)

---

## 3. Results Table

> **Status:** *No runs executed yet. Once `.github/workflows/load-test.yml` completes, populate this table verbatim from the uploaded artifact `loadtest/results/summary-table.md`.*

| RAM profile | Mode / Repeat | VUs | Achieved RPS (excl. 429) | Menu p95 / p99 (ms) | Dashboard p95 / p99 (ms) | Unexpected errors | 429s | Peak RAM (MiB / % budget) | Peak CPU (%) | OOM / restarts | Pass / Fail |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| 1 GiB VPS (768 MiB API) | warm_single #1–2 | 25, 50, 100, 200 | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* |
| 1 GiB VPS (768 MiB API) | cold_cache #1–2 | 50 | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* |
| 1 GiB VPS (768 MiB API) | burst #1 | 200 | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* |
| 2 GiB VPS (1792 MiB API) | warm_single #1–2 | 25, 50, 100, 200 | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* |
| 2 GiB VPS (1792 MiB API) | cold_cache #1–2 | 50 | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* |
| 2 GiB VPS (1792 MiB API) | burst #1 | 200 | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* | *pending* |

---

## 4. Code-Level Bottlenecks, Cache Effects, DB Limitations & Runner Contention

*The items below are **verified static findings from repository inspection** (not fabricated runtime metrics). They explain what to watch closely in the measured artifacts once executed:*

1. **Synchronous `gzipSync` on the Node.js Event Loop (`api-server/src/app.ts`):** Every JSON response `>= 1024` bytes (except warm-cached `/api/public/:slug/menu`) runs `zlib.gzipSync(..., { level: 6 })` synchronously on the main thread. Under 100–200 VUs on 1 vCPU, this can increase event-loop lag and tail latency (`p95`/`p99`).
2. **Warm Menu Cache Still Executes 2 MongoDB Queries (`api-server/src/routes/public.routes.ts`):** Even on a cache hit, `GET /api/public/:slug/menu` executes `Tenant.findOne` and `MenuPublication.findOne` before calling `getCachedMenu()`. Latency is therefore bounded by MongoDB Atlas RTT even when warm.
3. **Cold Cache Miss Executes 10 MongoDB Queries (`public.routes.ts`):** Cache misses query `Tenant`, `MenuPublication`, `Branding`, `Category`, `Product`, `Location`, `Offer`, `Feedback`, plus `Order` (30d) and `AnalyticsBucket` (30d) for smart badges, then run `JSON.stringify`, `gzipSync`, and SHA-1 ETag hashing. Any dashboard edit triggers `bumpMenuCacheVersion()`, causing a cache stampede if many public clients hit simultaneously.
4. **Unbounded `Feedback.find()` in Dashboard (`api-server/src/routes/dashboard-insights.routes.ts`):** `GET /api/dashboard/feedback` fetches all tenant feedback documents into Node.js memory before slicing `recentComments`, which will grow linearly with feedback volume.
5. **Per-Request DB Lookup in `requireAuth` (`api-server/src/middleware/auth.ts`):** Every dashboard call queries `User.findById` (and `Role.findById` when a custom role is assigned).
6. **Database Pool & Atlas Tier Limits (`api-server/src/index.ts`):** `mongoose.connect(env.mongoUri)` uses default driver settings (`maxPoolSize: 100`). On Atlas free/shared tiers (M0/M2), connection caps and shared-CPU throttling may become the primary bottleneck before VPS RAM is exhausted.
7. **Repeatability & Runner Contention:** `loadtest/scripts/sample-resources.sh` records `host_load1` (`/proc/loadavg`) and `host_mem_avail_mib` every 2 seconds alongside `docker stats`, and k6 records `dropped_iterations`. If `peakHostLoad1` approaches or exceeds `runnerCpuCount`, or `dropped_iterations > 0`, runner contention has tainted that stage and it must be re-run or scaled down.

---

## 5. Evidence Links & Measured vs. Estimated Values

- **Dedicated Branch:** `chore/cloud-load-testing`
- **Production-Equivalent Dockerfile:** [api-server/Dockerfile](./api-server/Dockerfile)
- **GitHub Actions Workflow:** [.github/workflows/load-test.yml](./.github/workflows/load-test.yml)
- **k6 Benchmark Script:** [loadtest/k6/benchmark.js](./loadtest/k6/benchmark.js)
- **Synthetic Seed & Cleanup:** [loadtest/scripts/seed.mjs](./loadtest/scripts/seed.mjs), [loadtest/scripts/cleanup.mjs](./loadtest/scripts/cleanup.mjs)
- **Resource Sampler & Aggregator:** [loadtest/scripts/sample-resources.sh](./loadtest/scripts/sample-resources.sh), [loadtest/scripts/aggregate-results.mjs](./loadtest/scripts/aggregate-results.mjs)
- **Workflow Run URL / Artifacts:** *Pending remote execution (will be linked from `loadtest/results/env-metadata.json` after run).*
- **Measured vs. Estimated:**
  - *Measured:* None yet (pending workflow execution).
  - *Estimated:* 256 MiB OS/reverse-proxy memory overhead; theoretical VU-to-RPS conversion (`VUs / 2s` think time).

---

## 6. Hardware Caveat (GitHub Runner vs. netcup VPS)

Do **not** equate GitHub-hosted runner performance with netcup VPS hardware:
- GitHub-hosted `ubuntu-latest` runners use shared Azure VM CPUs (typically 4 vCPUs, 16 GiB host RAM) in US/EU Azure regions; netcup VPS plans (e.g., VPS 250 / VPS 500 / VPS 1000) have different CPU generations, steal-time characteristics, disk I/O, and network paths to MongoDB Atlas.
- On a real VPS, the OS, systemd, Caddy/Nginx reverse proxy (TLS termination + gzip), log rotation, and security agents share the same 1 GiB or 2 GiB RAM pool as Node.js.
- Therefore, the GitHub Actions benchmark is a **reproducible comparative sizing gate** (to catch clear OOMs, memory leaks, or 1 GiB vs. 2 GiB failure cliffs), **not** a substitute for a staging benchmark on the purchased VPS.

---

## 7. Manual Execution Instructions, Recommended Fixes & Post-Purchase Staging Plan

### 7.1 How to Execute the Workflow Remotely
1. **Provision a Disposable Atlas Test Cluster:** Create a dedicated MongoDB Atlas cluster (e.g. M0/Flex in the target production region) with a least-privilege database user scoped only to a disposable database (e.g. `waleed_menu_loadtest`). **Never** use the production Atlas URI or customer data.
2. **Add GitHub Actions Secret:** In GitHub repository `Settings -> Secrets and variables -> Actions`, add `LOADTEST_MONGODB_URI` containing the disposable test database connection string.
3. **Register & Trigger the Workflow:**
   - Push `chore/cloud-load-testing` to `origin`.
   - Note: GitHub Actions only exposes `workflow_dispatch` in the Actions tab once `.github/workflows/load-test.yml` exists on the default branch (`main`). Either merge the workflow file via PR to `main` (it is strictly manual-only and never runs automatically on push), then go to **Actions -> API Cloud Load Test (1 GiB vs 2 GiB VPS) -> Run workflow** and select branch `chore/cloud-load-testing` (or `main`), `db_mode: atlas`, and your `db_region_label` (e.g. `atlas-m0-eu-central-1`).
   - *(Optional dry-run without Atlas)*: Select `db_mode: ephemeral_mongo` to verify the harness end-to-end against an isolated MongoDB 8 container on the runner (label results as local-DB dry-run, not Atlas).
4. **Inspect Artifacts:** Download `loadtest-results-<run_id>` from the completed workflow run. Inspect `env-metadata.json`, `summary-table.md`, per-run `k6-summary.json`, `resources.csv`, and `container.log`, then update Section 1, Section 3, and Section 5 of this report.

### 7.2 Prioritized Code Fixes Identified During Inspection
1. **Replace `gzipSync` in `api-server/src/app.ts`** with async `compression` middleware or offload gzip/brotli to the VPS reverse proxy (Caddy/Nginx) to prevent blocking the Node.js event loop.
2. **Add a short-TTL (e.g. 5–15s) in-memory cache for `Tenant` slug lookup and `MenuPublication` version** in `public.routes.ts` (or coalesce concurrent cold rebuilds with a single in-flight Promise) to eliminate 2 DB round-trips per warm menu hit and prevent cold-cache stampedes.
3. **Move `GET /api/dashboard/feedback` pagination/aggregation into MongoDB** (`$facet` / `.limit()`) instead of loading all feedback docs into Node.js memory.
4. **Configure explicit Mongoose pool & timeout options** (`maxPoolSize`, `serverSelectionTimeoutMS`, `socketTimeoutMS`) in `api-server/src/index.ts` and add a unique index on `MenuPublication.tenantId`.
5. **Harden reverse-proxy `X-Forwarded-For` handling** when deploying to a VPS so `app.set("trust proxy", 1)` only trusts the local Caddy/Nginx proxy and cannot be spoofed by external clients to bypass `express-rate-limit`.

### 7.3 Post-Purchase Staging Benchmark (Before Production Cutover)
Before switching DNS or Vercel rewrites to a newly purchased VPS:
1. Deploy the API container behind the real VPS reverse proxy (Caddy/Nginx with HTTPS/TLS) with real OS memory accounting (`free -m`, `vmstat`, `docker stats`) and the production-tier Atlas cluster region.
2. Run `loadtest/k6/benchmark.js` from an external machine (not on the VPS itself) against the staging HTTPS URL using synthetic fixtures (`25, 50, 100, 200` VUs + cold-cache + burst + 10-minute sustained test).
3. Verify zero OOM kills (`dmesg | grep -i oom`), swap usage near zero, TLS + reverse proxy overhead within budget, and latency/error SLAs met before production cutover.
