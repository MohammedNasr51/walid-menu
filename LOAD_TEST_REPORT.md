# Waleed Digital Menu — Cloud Load Testing Report

> **Execution Status:** **COMPLETED (Initial Cloud Dry-Run — `db_mode: ephemeral_mongo`)**  
> **Workflow Run:** https://github.com/MohammedNasr51/walid-menu/actions/runs/51856495281 (`success`, `1h 8m 50s`)  
> **Branch & Commit:** `chore/cloud-load-testing` @ `c2dca3d73becab5ccc213c1530b939a7e028a90e` (nothing merged into `main`)  
> **Artifact:** `loadtest-results-51856495281` (ID `17879685088`, `141,614` bytes)  
> **Live Production Impact:** None. Zero load sent to Vercel, Deno Deploy, production MongoDB Atlas, or production Cloudflare R2. Zero infrastructure charges incurred.

---

## 1. Executive Summary & VPS Recommendation

- **Provisional Recommendation:** **1 GiB VPS is provisionally sufficient for the Node.js API process under realistic load (with large memory headroom), pending a final Atlas-backed confirmation run and post-purchase staging validation.**
- **Why 1 GiB Passed Clearly in This Benchmark:**
  - Across all 11 runs on the **1 GiB VPS model** (`768 MiB` API container limit, `576 MiB` V8 heap limit, `1.0` vCPU cap) — including **200 VUs (~85.0 RPS)**, **cold-cache + dashboard writes (50 VUs)**, and a **200 VU burst (~82.4 RPS)** — the API container peaked at only **`73.1 – 80.8 MiB` RAM (`9.5% – 10.5%` of the 768 MiB API budget)**, with **`0` OOM kills**, **`0` restarts**, **`0` unexpected errors**, and **`0` dropped iterations**.
  - Peak CPU on `1.0` vCPU reached **`20.6% – 22.6%`** at 25–50 VUs (warm), **`31.1% – 34.7%`** at 50 VUs (cold cache), **`29.7% – 33.6%`** at 100 VUs (~42.2 RPS), and **`38.8% – 43.6%`** at 200 VUs (~85.0 RPS).
  - The **2 GiB VPS model** (`1792 MiB` API container limit) showed nearly identical throughput and latency, with slightly higher peak RAM (`77.5 – 90.2 MiB`, `4.3% – 5.0%` of budget) simply because V8's larger `--max-old-space-size=1408` defers garbage collection longer.
- **Why This Remains Provisional (Not Yet Final Cutover Sign-Off):**
  - This run used **`ephemeral_mongo`** (local MongoDB 8 container on the runner, `< 1 ms` DB RTT) rather than an isolated remote **MongoDB Atlas** cluster. Real Atlas network latency (typically `15–40 ms` RTT per query) and shared-tier throttling will raise latency and hold more concurrent promises/sockets in memory.
  - Even with Atlas RTT, Node.js memory usage (`~81 MiB` vs. `614.4 MiB` 80%-of-budget ceiling) leaves **> 530 MiB** of unused headroom in the 1 GiB profile. Choose **2 GiB** only if you plan to co-host additional services on the VPS (e.g. local MongoDB, Redis, heavy logging/monitoring agents) or want extra OS page-cache/buffer margin for future growth; otherwise **1 GiB** meets realistic cafe/patisserie demand with substantial headroom once confirmed against Atlas.

---

## 2. Environment, Assumptions, Traffic Mix & Target Load

### 2.1 Measured Runner & Container Environment (`env-metadata.json`)
- **Workflow Run:** `51856495281` (`2026-12-25T22:20:13Z`, trigger: `push` to `chore/cloud-load-testing`)
- **Commit SHA:** `c2dca3d73becab5ccc213c1530b939a7e028a90e`
- **Runner Hardware:** GitHub-hosted `ubuntu-latest` (`Linux 7.0.0-1024-azure`), **`4` vCPUs** (`Intel(R) Xeon(R) 6973P-C`), **`15,982 MiB`** host RAM
- **Container Runtime:** `api-server/Dockerfile` (`node:22-slim`), **Node.js `v22.24.0`**, `NODE_ENV=production`, `1.0` vCPU Docker limit (`--cpus 1.0`), no swap (`--memory-swap == --memory`)
- **Load Generator:** **k6 `v0.54.0`** (`linux/amd64`) running **outside** the API container
- **Database:** `ephemeral_mongo` (`mongo:8` container on isolated `loadtest-net`, label `ephemeral-mongo-8-runner-local`) — **local runner network (< 1 ms RTT), NOT Atlas**
- **Uploads:** Excluded (`production R2 untouched`; image upload capacity unmeasured)

### 2.2 VPS RAM Modeling & Explicit Assumptions *(Estimates, Not Full VPS Emulation)*
| Model | Total VPS RAM | Estimated OS + Reverse Proxy Overhead | API Container `--memory` / `--memory-swap` | V8 `--max-old-space-size` | 80% Peak RAM Pass Threshold | Container CPU Limit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **1 GiB VPS** | 1024 MiB | 256 MiB *(estimate)* | 768 MiB (no swap) | 576 MiB | 614.4 MiB | `1.0` vCPU |
| **2 GiB VPS** | 2048 MiB | 256 MiB *(estimate)* | 1792 MiB (no swap) | 1408 MiB | 1433.6 MiB | `1.0` vCPU |

- **Explicit Caveat:** Cgroup-bounded containers on a GitHub Actions runner approximate API process RAM/CPU ceilings only; they do **not** emulate a full VPS kernel, reverse-proxy TLS termination, disk I/O, or netcup hardware.

### 2.3 Synthetic Fixtures, Traffic Mix & Provisional Acceptance Criteria
- **Synthetic Tenant (`loadtest-patisserie`):** 8 categories, 49 products (48 catalog items across piece/kg units with variants/extras/discounts + 1 mutable product), 3 locations, 4 active offers, 40 historical orders, 28 analytics buckets, 25 feedback entries (10 approved). Fully cleaned up at the end of the run (`Clean up synthetic test resources` step: `success`).
- **Traffic Mix (`loadtest/k6/benchmark.js`, mean think time `2.0s` = `1–3s` uniform):**
  - **70% Public Menu Reads (`menu_read_duration`):** 55% `GET /api/public/:slug/menu` (gzip), 10% `GET /api/public/:slug/offers`, 5% `GET /api/public/:slug`.
  - **15% Public Bounded Writes (`public_write_duration`):** 12% `POST /api/public/:slug/events` (bounded `$inc` upsert), 3% `POST /api/public/:slug/orders` (bounded 3-slot `attemptId` pool per VU, distinct per-VU `X-Forwarded-For` IP under active production `express-rate-limit`).
  - **15% Authenticated Dashboard Reads (`dashboard_op_duration`):** single `POST /api/auth/login` in `setup()`, reusing `menu_session` cookie across `/overview`, `/products?page=1&limit=25`, `/orders?limit=50`, `/analytics`, `/notifications`.
  - **Cold-Cache Mode (`cold_cache`, 50 VUs):** adds a 1-VU background loop executing `PATCH /api/dashboard/products/:mutableProductId` every 5s (`36` cache invalidations per 180s run) with production CSRF headers (`Origin` + `X-Requested-With`).
- **Provisional Acceptance Criteria:** Menu read `p95 < 500 ms`, Dashboard `p95 < 1000 ms`, Unexpected error rate `< 1%`, `0` OOM/restarts, Peak RAM `< 80%` of API budget. Rate-limited `429`s are reported separately and excluded from achieved RPS.

---

## 3. Measured Results Table (`ephemeral_mongo`, Run `51856495281`)

> **Note on `p99`:** In run `51856495281`, k6's default `summaryTrendStats` emitted `p50` (`med`), `p90`, `p95`, and `max`, omitting `p99` (`N/A` below). Observed `max` latencies at 200 VUs were `169.5 – 247.2 ms` (menu) and `137.5 – 241.9 ms` (dashboard). This harness defect has been fixed in `loadtest/k6/benchmark.js` (`summaryTrendStats` now includes `p(99)`) for subsequent Atlas runs.

| RAM profile | Mode / Repeat | VUs | Achieved RPS (excl. 429) | Menu p95 / p99 (ms) | Dashboard p95 / p99 (ms) | Unexpected errors | 429s | Peak RAM (MiB / % budget) | Peak CPU (%) | OOM / restarts | Pass / Fail |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| 1 GiB VPS (768 MiB API) | warm_single #1 | 25 | 10.43 | 4.3 / N/A | 7.2 / N/A | 0 (0.00%) | 0 | 76.5 / 10.0% | 22.4% | no / 0 | PASS |
| 1 GiB VPS (768 MiB API) | warm_single #2 | 25 | 10.61 | 4.4 / N/A | 6.8 / N/A | 0 (0.00%) | 0 | 75.5 / 9.8% | 20.6% | no / 0 | PASS |
| 1 GiB VPS (768 MiB API) | warm_single #1 | 50 | 21.00 | 3.8 / N/A | 6.2 / N/A | 0 (0.00%) | 0 | 75.3 / 9.8% | 21.4% | no / 0 | PASS |
| 1 GiB VPS (768 MiB API) | warm_single #2 | 50 | 21.26 | 3.7 / N/A | 6.3 / N/A | 0 (0.00%) | 0 | 76.6 / 10.0% | 22.6% | no / 0 | PASS |
| 1 GiB VPS (768 MiB API) | warm_single #1 | 100 | 42.12 | 3.4 / N/A | 6.2 / N/A | 0 (0.00%) | 0 | 80.4 / 10.5% | 33.6% | no / 0 | PASS |
| 1 GiB VPS (768 MiB API) | warm_single #2 | 100 | 42.28 | 3.5 / N/A | 6.3 / N/A | 0 (0.00%) | 0 | 77.0 / 10.0% | 29.7% | no / 0 | PASS |
| 1 GiB VPS (768 MiB API) | warm_single #1 | 200 | 85.03 | 3.3 / N/A | 6.6 / N/A | 0 (0.00%) | 0 | 73.1 / 9.5% | 38.8% | no / 0 | PASS |
| 1 GiB VPS (768 MiB API) | warm_single #2 | 200 | 85.02 | 3.3 / N/A | 6.8 / N/A | 0 (0.00%) | 0 | 76.1 / 9.9% | 43.6% | no / 0 | PASS |
| 1 GiB VPS (768 MiB API) | cold_cache #1 | 50 | 21.56 | 4.1 / N/A | 7.1 / N/A | 0 (0.00%) | 0 | 80.6 / 10.5% | 34.7% | no / 0 | PASS |
| 1 GiB VPS (768 MiB API) | cold_cache #2 | 50 | 21.35 | 4.5 / N/A | 7.3 / N/A | 0 (0.00%) | 0 | 79.2 / 10.3% | 31.1% | no / 0 | PASS |
| 1 GiB VPS (768 MiB API) | burst #1 | 200 | 82.41 | 3.8 / N/A | 7.2 / N/A | 0 (0.00%) | 0 | 80.8 / 10.5% | 33.3% | no / 0 | PASS |
| 2 GiB VPS (1792 MiB API) | warm_single #1 | 25 | 10.55 | 4.4 / N/A | 6.9 / N/A | 0 (0.00%) | 0 | 82.0 / 4.6% | 21.4% | no / 0 | PASS |
| 2 GiB VPS (1792 MiB API) | warm_single #2 | 25 | 10.45 | 4.4 / N/A | 6.9 / N/A | 0 (0.00%) | 0 | 85.7 / 4.8% | 24.2% | no / 0 | PASS |
| 2 GiB VPS (1792 MiB API) | warm_single #1 | 50 | 21.17 | 3.6 / N/A | 6.3 / N/A | 0 (0.00%) | 0 | 85.5 / 4.8% | 23.4% | no / 0 | PASS |
| 2 GiB VPS (1792 MiB API) | warm_single #2 | 50 | 21.15 | 3.9 / N/A | 6.5 / N/A | 0 (0.00%) | 0 | 77.5 / 4.3% | 23.3% | no / 0 | PASS |
| 2 GiB VPS (1792 MiB API) | warm_single #1 | 100 | 42.20 | 3.3 / N/A | 6.1 / N/A | 0 (0.00%) | 0 | 88.8 / 5.0% | 26.6% | no / 0 | PASS |
| 2 GiB VPS (1792 MiB API) | warm_single #2 | 100 | 42.35 | 3.5 / N/A | 6.4 / N/A | 0 (0.00%) | 0 | 83.3 / 4.6% | 30.1% | no / 0 | PASS |
| 2 GiB VPS (1792 MiB API) | warm_single #1 | 200 | 84.82 | 3.2 / N/A | 6.6 / N/A | 0 (0.00%) | 0 | 89.9 / 5.0% | 39.1% | no / 0 | PASS |
| 2 GiB VPS (1792 MiB API) | warm_single #2 | 200 | 84.63 | 4.0 / N/A | 7.3 / N/A | 0 (0.00%) | 0 | 90.2 / 5.0% | 39.7% | no / 0 | PASS |
| 2 GiB VPS (1792 MiB API) | cold_cache #1 | 50 | 21.24 | 4.3 / N/A | 7.2 / N/A | 0 (0.00%) | 0 | 87.3 / 4.9% | 35.0% | no / 0 | PASS |
| 2 GiB VPS (1792 MiB API) | cold_cache #2 | 50 | 21.52 | 4.1 / N/A | 7.0 / N/A | 0 (0.00%) | 0 | 85.5 / 4.8% | 28.3% | no / 0 | PASS |
| 2 GiB VPS (1792 MiB API) | burst #1 | 200 | 82.27 | 3.7 / N/A | 6.8 / N/A | 0 (0.00%) | 0 | 82.0 / 4.6% | 36.7% | no / 0 | PASS |

---

## 4. Bottlenecks, Cache Effects, Database Limitations, Repeatability & Runner Contention

### 4.1 Observed Cache & CPU Effects (Measured)
- **Cold-cache CPU penalty:** At 50 VUs (~21.3 RPS), invalidating `menuCache` every 5 seconds (`36` dashboard `PATCH` writes per 180s run) raised peak CPU from **`21.4% – 23.4%`** (warm) to **`28.3% – 35.0%`** (cold) and increased menu read `p95` from `3.6 – 3.9 ms` to `4.1 – 4.5 ms` (+15–20%), confirming the extra cost of 10-query menu rebuilds + `JSON.stringify` + `gzipSync`.
- **Memory stability:** Peak container RAM stayed remarkably flat from 25 VUs (`75.5 – 85.7 MiB`) through 200 VUs (`73.1 – 90.2 MiB`), showing no unbounded per-request memory growth during the 3-minute stages.
- **CPU scaling:** Peak CPU scaled smoothly with RPS (~`21%` at 10–21 RPS -> `~30–34%` at 42 RPS -> `~39–44%` at 85 RPS on `1.0` vCPU). At 200 VUs (~85 RPS), the API still had > 55% CPU headroom on 1 vCPU of the runner's Xeon 6973P-C.

### 4.2 Database Limitations & Code-Level Bottlenecks to Watch on Atlas
1. **Local DB vs. Atlas RTT:** `ephemeral_mongo` eliminates WAN RTT. Over MongoDB Atlas (15–40 ms RTT), warm `GET /api/public/:slug/menu` still performs **2 sequential DB queries** (`Tenant.findOne` + `MenuPublication.findOne`) before hitting `menuCache`, adding ~30–80 ms per request, and cold misses execute **10 queries** across 3 sequential waves.
2. **Synchronous `gzipSync` (`api-server/src/app.ts`):** Blocks the Node.js event loop on every JSON response `>= 1024` bytes except warm-cached `/menu`. Under slower VPS CPUs or larger catalogs, this will increase tail latency (`max` reached `247 ms` at 200 VUs even with local MongoDB).
3. **Unbounded `Feedback.find()` (`dashboard-insights.routes.ts`):** Loads all tenant feedback documents into Node.js memory before slicing in JS.
4. **Per-request DB lookup in `requireAuth` (`middleware/auth.ts`):** Queries `User.findById` (+ optional `Role.findById`) on every authenticated dashboard request.
5. **Mongoose default pool (`maxPoolSize: 100`):** May need explicit capping on shared Atlas tiers (M0/Flex) to avoid connection saturation.

### 4.3 Repeatability & Runner Contention (Measured)
- **Zero runner contention:** `peakHostLoad1` ranged from **`0.26` to `1.29`** across all 22 runs on the 4-vCPU runner (`< 33%` host load), and k6 recorded **`0` dropped iterations** in every run.
- **Strong repeatability:** Repeat #1 and Repeat #2 matched within `±0.3 RPS` and `±0.8 ms` p95 across every stage on both profiles.

---

## 5. Evidence Links & Measured vs. Estimated Values

- **Workflow Run:** https://github.com/MohammedNasr51/walid-menu/actions/runs/51856495281
- **Commit:** `c2dca3d73becab5ccc213c1530b939a7e028a90e` (branch `chore/cloud-load-testing`)
- **Artifact:** `loadtest-results-51856495281` (ID `17879685088`, retained 14 days) containing `env-metadata.json`, `summary-table.md`, `summary.json`, `fixtures.json`, and all 22 per-run directories (`k6-summary.json`, `k6-stdout.log`, `resources.csv`, `resources-summary.json`, `run-meta.json`, `container.log`).
- **Benchmark Code:** [api-server/Dockerfile](./api-server/Dockerfile), [.github/workflows/load-test.yml](./.github/workflows/load-test.yml), [loadtest/k6/benchmark.js](./loadtest/k6/benchmark.js), [loadtest/scripts/seed.mjs](./loadtest/scripts/seed.mjs), [loadtest/scripts/cleanup.mjs](./loadtest/scripts/cleanup.mjs), [loadtest/scripts/sample-resources.sh](./loadtest/scripts/sample-resources.sh), [loadtest/scripts/run-profile.sh](./loadtest/scripts/run-profile.sh), [loadtest/scripts/aggregate-results.mjs](./loadtest/scripts/aggregate-results.mjs).
- **Measured vs. Estimated:**
  - *Measured:* All values in Section 2.1, Section 3, and Section 4.1 / 4.3 come directly from run `51856495281` artifacts.
  - *Estimated:* `256 MiB` OS + reverse-proxy overhead assumption; projected Atlas RTT latency impact (`30–80 ms` warm / `50–150+ ms` cold).

---

## 6. VPS Recommendation & Hardware Caveat

- **Does the cheaper 1 GiB plan meet realistic demand with headroom?**
  - Based on the measured API footprint (**`~81 MiB` peak RAM** at 200 VUs / 85 RPS, only **10.5%** of the 768 MiB container budget), the **1 GiB VPS plan has ample RAM headroom for the Node.js API container** assuming a lightweight reverse proxy (Caddy/Nginx ~30–60 MiB) and standard Linux OS (~150–200 MiB).
  - **Do not equate GitHub runner CPU/network performance with netcup VPS hardware:** GitHub's `Intel Xeon 6973P-C` is a high-frequency enterprise CPU, and `ephemeral_mongo` had `< 1 ms` local RTT. A budget 1 GiB VPS may have slower single-core performance (raising `gzipSync` CPU % at 200 VUs) and real WAN latency to Atlas.
  - **Recommended Path:** Run one confirmation pass with `db_mode: atlas` against a disposable Atlas cluster (no cost on M0) to verify real Atlas RTT + `p99` latency before purchasing, then validate on the purchased VPS in staging before cutover.

---

## 7. Prioritized Fixes, Atlas Confirmation & Post-Purchase Staging Plan

### 7.1 Implemented Backend Optimizations (On `chore/cloud-load-testing`)
All five pre-cutover optimizations identified during repository inspection have now been implemented on `chore/cloud-load-testing` (ready for the Atlas confirmation benchmark):
1. **Async Gzip Compression (`api-server/src/app.ts`, `api-server/src/routes/public.routes.ts`):** Replaced synchronous `gzipSync` with async `node:zlib` `gzip` (offloading compression to the libuv threadpool so the event loop is not blocked).
2. **Short-TTL Tenant/Version Cache + Cold-Cache Stampede Coalescing (`api-server/src/menu-cache.ts`, `api-server/src/routes/public.routes.ts`):** Caches active `Tenant` + `MenuPublication` version lookups for `MENU_VERSION_CACHE_TTL_MS` (default `5000 ms`) while **immediately invalidating** on any dashboard write (`invalidateMenuCache`), and coalesces concurrent cold-cache rebuilds into a single DB query wave.
3. **Bounded `GET /api/dashboard/feedback` (`api-server/src/routes/dashboard-insights.routes.ts`):** Uses MongoDB `Feedback.aggregate` for rating totals and `.limit(query.limit)` for recent comments instead of loading all feedback documents into Node.js memory.
4. **Explicit Mongoose Pool & Timeouts (`api-server/src/config.ts`, `api-server/src/index.ts`):** Configures `MONGO_MAX_POOL_SIZE` (default `20`), `MONGO_MIN_POOL_SIZE` (`2`), `serverSelectionTimeoutMS` (`5000`), and `socketTimeoutMS` (`30000`).
5. **Hardened Reverse Proxy Configuration (`api-server/src/config.ts`, `api-server/src/app.ts`, `DEPLOYMENT.md`):** Makes `TRUST_PROXY` configurable (recommended `TRUST_PROXY=loopback` on VPS behind local Caddy/Nginx) and documents IP header overwriting in `DEPLOYMENT.md`.

### 7.2 Next Step — Atlas Confirmation Run (Zero Cost on Atlas M0)
1. Provision a disposable MongoDB Atlas M0 test cluster in your target production region and save its connection string in GitHub Actions secret `LOADTEST_MONGODB_URI`.
2. Trigger `API Cloud Load Test (1 GiB vs 2 GiB VPS)` via `workflow_dispatch` with `db_mode: atlas` and `db_region_label: atlas-m0-<region>` (now capturing `p99` automatically).

### 7.3 Post-Purchase Staging Benchmark (Before Production Cutover)
1. Deploy the API container behind Caddy/Nginx with HTTPS/TLS on the purchased VPS pointing at the target Atlas region.
2. Run `loadtest/k6/benchmark.js` from an external machine against the staging HTTPS URL (`25, 50, 100, 200` VUs + cold-cache + burst + 10-minute sustained test) using synthetic fixtures.
3. Verify `0` OOM kills (`dmesg | grep -i oom`), near-zero swap, TLS/proxy overhead within RAM budget, and p95/p99 SLAs before switching production DNS / Vercel rewrites.
