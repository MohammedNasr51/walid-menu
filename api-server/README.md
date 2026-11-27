# API server

Copy `.env.example` to `.env`, start MongoDB from the repository root, then run `npm run seed` and `npm run dev`. The API derives `tenantId` exclusively from the authenticated user for dashboard requests and from the server-resolved slug for public requests.
