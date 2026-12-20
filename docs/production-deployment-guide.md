# Production Deployment Guide — Waleed Digital Menu

- **Date:** 2026-12-21
- **Target Annual Budget:** 1,000 – 2,000 EGP/year (~$18.50 – $37 USD/year at ~54 EGP/USD)
- **Project Components:**
  - `menu-web/` — Public Menu (Vite + React static SPA / PWA)
  - `dashboard-web/` — Staff Dashboard (Vite + React static SPA / PWA + same-origin `/api/*` reverse proxy for first-party auth cookies)
  - `api-server/` — Backend API (Express + Mongoose, runs natively on **Node.js 22** or Deno)
  - **Database** — MongoDB (`waleed_menu`, lightweight single-cafe dataset, typically < 50 MB)
  - **Media Storage** — Cloudflare R2 (`waleed-menu-media`, client-optimized WebP images, typically < 0.5 GB)

---

## 1. Key Platform Facts (Verified Dec 2026)

### Cloudflare R2 Free Tier — Permanent, Not a Trial
- **Duration:** **Permanent (always free)** — resets every monthly billing cycle with no expiration date.
- **Monthly Free Allowance (Standard Storage):**
  - **10 GB-month** storage
  - **1 million** Class A operations (uploads, deletes, lists)
  - **10 million** Class B operations (reads)
  - **$0 egress** (unlimited free bandwidth)
- **Why you won't exceed it:** `dashboard-web` optimizes uploaded images client-side to WebP (<= 1600 px, ~100–250 KB each) and `api-server` automatically deletes unused/replaced R2 objects. Even 1,000 HD photos is only ~0.2 GB.
- **Production Warning (`r2.dev`):** The managed `pub-xxxx.r2.dev` URL is **rate-limited** by Cloudflare (`429 Too Many Requests` under spikes) and intended for testing only. For production, bind a free **Custom Domain** (e.g., `media.yourdomain.com`) to the `waleed-menu-media` bucket in Cloudflare to remove rate limits and enable Cloudflare CDN edge caching (cached reads don't even count toward the 10M Class B allowance).

### Deno & Cloudflare Acquisition — Deno Deploy Shutting Down (~April 2027)
- On **October 9, 2026**, the Deno team joined Cloudflare.
- **Deno Deploy is shutting down ~6 months after the announcement (around April 2027).**
- **Do not rely on Deno Deploy long-term** — plan to migrate `api-server` off Deno Deploy before April 2027.
- **Why not Cloudflare Workers Free for `api-server`?**
  - Workers Free has a strict **10 ms CPU limit per request**. Running Express + Mongoose + password hashing (`bcryptjs`) + `zlib.gzipSync` risks hitting `Error 1102 (CPU limit exceeded)`.
  - Workers Paid raises the CPU limit, but costs **$5/month ($60/year ≈ 3,250 EGP/year)**, which exceeds the 1,000–2,000 EGP/year budget.
- **Good news:** `api-server` already runs natively on **Node.js 22** with zero code changes.

### Vercel Hobby vs. Cloudflare Pages / Workers Static Assets
- **Vercel Hobby (Free):** Explicitly **forbids commercial use** in its Terms of Service (business/cafe sites risk suspension or forced upgrade to $20/month Pro).
- **Cloudflare Pages / Workers Static Assets (Free):** Explicitly **allows commercial use**, includes unlimited static bandwidth, free HTTPS, and fast MENA/Egypt edge CDN.

### MongoDB Atlas M0 (Free Tier)
- **Permanent free tier** (not a trial), **commercial use allowed**.
- **Limits:** 512 MB storage, 500 concurrent connections, ~100 ops/sec — plenty for a single cafe menu + orders + audit logs.
- **Note:** Pauses only after **30 consecutive days of zero connections** (won't happen on an active menu).

---

## 2. Why a Custom Domain Matters (`yourdomain.com`)

Right now, your URLs use free platform subdomains (`*.vercel.app`, `*.workers.dev`, `*.deno.net`, `*.r2.dev`).

Buying **one** custom `.com` domain (e.g., `waleedeltantawy.com`) on **Cloudflare Registrar** costs **$11.17/year (~600 EGP/year)** at-cost with no renewal markup, and gives you **unlimited free subdomains**:

| Subdomain | Purpose |
| --- | --- |
| `waleedeltantawy.com` | Public Menu (`menu-web`) |
| `admin.waleedeltantawy.com` | Staff Dashboard (`dashboard-web`) |
| `api.waleedeltantawy.com` | Backend API (`api-server`) |
| `media.waleedeltantawy.com` | Cloudflare R2 Images (removes `r2.dev` rate limits + adds CDN) |

**Crucial Cafe Benefit:** Once QR codes are printed on tables and packaging using your own domain (`waleedeltantawy.com`), you can change hosting providers later (Vercel -> Cloudflare -> VPS) **without ever reprinting the cafe's QR codes**.

---

## 3. Production Deployment Options (1,000 – 2,000 EGP/Year)

### Option 1 (Recommended): Hybrid Cloudflare + Annual Budget VPS (~1,400 – 1,800 EGP/year)

Best balance of Egypt/MENA loading speed, commercial compliance, zero Deno shutdown risk, and low maintenance.

| Component | Provider | Annual Cost | Notes |
| --- | --- | --- | --- |
| **Custom Domain (`.com`)** | Cloudflare Registrar | ~$11.17 (~600 EGP) | Free DNS, SSL, and DDoS protection |
| **`menu-web` & `dashboard-web`** | Cloudflare Pages / Workers Static Assets (Free) | $0 | Commercial use allowed, instant Egypt edge CDN |
| **Images** | Cloudflare R2 (`media.yourdomain.com`) | $0 | Permanent 10 GB free, CDN cached, zero egress |
| **`api-server` (Node.js 22)** | Annual KVM VPS (e.g., RackNerd 1–2 GB promo) | ~$15 – $22 (~800 – 1,200 EGP) | Runs Express + Mongoose natively via `pm2`/Caddy, no 10 ms CPU cap |
| **Database** | MongoDB Atlas M0 (Free) | $0 | Permanent 512 MB, saves VPS RAM, managed stability |
| **Total** | | **~1,400 – 1,800 EGP / year** | Cleanly inside 1,000–2,000 EGP/year |

> **Latency tip:** Choose a **European VPS datacenter** (Netherlands/Germany) if available (~50–70 ms from Egypt) rather than a US datacenter (~150–180 ms).

---

### Option 2: Single All-in-One VPS + Free R2 (~1,400 – 2,000 EGP/year)

Everything runs on one Linux VPS behind **Caddy** or **Nginx** (automatic Let's Encrypt HTTPS):
- Serves static `menu-web` build (`yourdomain.com`) and `dashboard-web` build (`admin.yourdomain.com`).
- Reverse-proxies `/api/*` locally to `api-server` on `localhost` (keeps dashboard auth cookies first-party automatically).
- Runs `api-server` on Node.js 22 (`pm2` or `systemd`).
- **Database:**
  - *Safest:* Keep **MongoDB Atlas M0 Free** (lets a cheaper 1–1.5 GB RAM VPS ~$15–$22/yr run effortlessly).
  - *Zero DB limits:* Self-host MongoDB locally on a **2 GB RAM KVM VPS** (~$30–$36/yr; ensure CPU supports AVX for MongoDB 5+, cap WiredTiger cache to `0.5 GB`, add 2 GB swap, and schedule a daily `mongodump` backup to your free R2 bucket).
- **Images:** Still **keep Cloudflare R2** ($0 forever, already integrated in `cloudflare-storage.ts` and `media-cleanup.ts`, protects media if the VPS disk fails).

---

### Option 3: Temporary Free Testing Bridge (Right Now — $0)

While deciding on a VPS/domain (before April 2027):
- **`menu-web`** on Cloudflare Workers Static Assets / Pages (e.g., `https://waleedeltantawy.mnasr0868.workers.dev`) pointing `VITE_API_URL=https://walid-menu.mohamednasr.deno.net/api`.
- **`dashboard-web`** on Cloudflare Pages/Workers with a small `/api/*` proxy Worker/Function forwarding to `https://walid-menu.mohamednasr.deno.net/api/*` (so first-party session cookies work in Chrome & Safari).
- **Deno Deploy `CLIENT_ORIGINS`:** Include every active frontend origin (comma-separated, strictly `https://`, no trailing slash), e.g.:
  ```text
  https://walid-menu.vercel.app,https://walid-menu-dashboard.vercel.app,https://waleedeltantawy.mnasr0868.workers.dev
  ```

---

## 4. Production Launch Checklist

1. **Domain & DNS:** Register a `.com` domain on Cloudflare Registrar (~$11.17/yr).
2. **R2 Custom Domain:** Attach `media.<yourdomain>` to `waleed-menu-media` and update `CF_R2_PUBLIC_URL` on `api-server` (removing `r2.dev` throttling).
3. **Backend Migration (before April 2027):** Deploy `api-server` on a Node.js 22 VPS behind Caddy/Nginx at `api.<yourdomain>` with all required env vars (`MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGINS`, `CF_ACCOUNT_ID`, `CF_R2_BUCKET`, `CF_R2_PUBLIC_URL`, `CF_R2_API_TOKEN`).
4. **Frontends:** Point `menu-web` (`VITE_API_URL=https://api.<yourdomain>/api`) and `dashboard-web` (`/api/*` proxy -> `https://api.<yourdomain>/api/*`, `VITE_PUBLIC_MENU_URL=https://<yourdomain>/waleed-eltantawy`) to the custom domain.
5. **Verify Live:** Confirm `/api/health` returns `{ "ok": true }`, test dashboard login + reload in Chrome & Safari, and verify an authenticated R2 image upload + removal.
