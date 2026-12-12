# surgical-be

Backend API for the surgical ERP, built with **Node.js + TypeScript + Express 5**,
**Prisma 7** on **PostgreSQL**, **Zod** for validation and **Winston** for logging.

## Requirements

- Node.js >= 20
- PostgreSQL (local or Docker)

## Getting started

```bash
npm install            # also runs `prisma generate`
cp .env.example .env   # then adjust DATABASE_URL if needed
npm run db:migrate     # create/apply migrations
npm run dev            # start with hot reload
```

The API listens on `http://localhost:4000` by default.

> **Local database used by `.env.example`**
> `postgresql://surgical:surgical@localhost:5433/surgical_be`
> This points at the existing `surgical-erp-db` Postgres container (host port
> `5433`), with a dedicated `surgical_be` database. Update `DATABASE_URL` if you
> prefer another instance.

### Production

```bash
npm run build          # prisma generate + tsc -> dist/
npm run db:deploy      # apply pending migrations
npm start              # node dist/index.js
```

## Scripts

| Script              | Description                                  |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | Run with hot reload (`tsx watch`)            |
| `npm run build`     | Generate Prisma Client and compile to `dist/` |
| `npm start`         | Run the compiled server                      |
| `npm run typecheck` | Type-check without emitting                  |
| `npm run db:generate` | Regenerate Prisma Client                   |
| `npm run db:migrate`  | Create and apply a migration in development |
| `npm run db:deploy`   | Apply migrations in production             |
| `npm run db:seed`     | Seed/update the env auth user              |
| `npm run db:push`     | Push schema without a migration            |
| `npm run db:reset`    | Reset the database and re-apply migrations |
| `npm run db:studio`   | Open Prisma Studio                          |

## Health endpoints

Health probes are intentionally **unversioned and mounted at the root**, following
common production practice (Kubernetes probes, Docker `HEALTHCHECK`, load
balancers). They are not part of the `/api/v1` business API.

| Endpoint           | Description                                                 |
| ------------------ | ----------------------------------------------------------- |
| `GET /health`      | Readiness check: API **and** PostgreSQL. `503` if the DB is down. |
| `GET /health/live` | Liveness check: no external dependencies.                    |

Example response:

```json
{
  "status": "ok",
  "timestamp": "2026-11-13T05:39:46.826Z",
  "uptimeSeconds": 2.18,
  "environment": "development",
  "checks": {
    "database": { "status": "up", "latencyMs": 2.77 }
  }
}
```

## Project structure

```
prisma/
  schema.prisma          # datasource, generator, models
  migrations/            # SQL migrations
src/
  app.ts                 # Express app (middleware + routes)
  index.ts               # Server bootstrap and graceful shutdown
  config/env.ts          # Environment variables validated with Zod
  controllers/
    inventory.controller.ts  # Inventory request handlers
  lib/
    api-error.ts         # ApiError helpers (400/401/403/404/409/...)
    logger.ts            # Winston logger (+ http child logger)
    prisma.ts            # PrismaClient singleton with pg driver adapter
    validation/
      inventory.ts       # Zod schemas for inventory input/output
  middleware/
    error-handler.ts     # Central error handling / JSON error shape
    not-found.ts         # 404 handler
    request-logger.ts    # Request id + access logging
    validate.ts          # Zod request validation middleware
  routes/
    index.ts             # Business API router (mounted at /api/v1)
    inventory.route.ts   # REST routes for /api/v1/inventory
    health.route.ts      # Operational health/liveness routes (mounted at /health)
  generated/prisma/      # Generated Prisma Client (git-ignored)
```

## Inventory API

Mounted at `/api/v1/inventory`.

| Method   | Path        | Description                              |
| -------- | ----------- | ---------------------------------------- |
| `GET`    | `/`         | List all items (newest first)            |
| `POST`   | `/`         | Create an item                           |
| `GET`    | `/:id`      | Get one item                             |
| `PATCH`  | `/:id`      | Partially update an item                 |
| `DELETE` | `/:id`      | Delete an item                           |

`POST` body:

```json
{
  "productName": "Scalpel",
  "code": "scl-01",
  "quantity": 10,
  "description": "No. 10 blade",
  "status": "AVAILABLE"
}
```

Notes:

- `code` is unique and normalized to uppercase; duplicates return `409`.
- `status` is `AVAILABLE` or `OUT_OF_STOCK`.
- `PATCH` accepts any subset of the `POST` fields.
- `DELETE` returns `204 No Content`.
- Invalid bodies/ids return `400` with field-level `details`; unknown ids return `404`.

## Authentication API

Mounted at `/api/v1/auth`. Login returns a short-lived **access token** and a
long-lived **refresh token**. Send the access token as
`Authorization: Bearer <accessToken>` to protected endpoints. When it expires,
exchange the refresh token for a new pair.

| Method | Path          | Description                                      |
| ------ | ------------- | ------------------------------------------------ |
| `POST` | `/login`      | `{ username, password }` -> token pair           |
| `POST` | `/refresh`    | `{ refreshToken }` -> rotated token pair         |
| `POST` | `/logout`     | `{ refreshToken }` -> revoke that token (`204`)  |
| `POST` | `/logout-all` | Revoke all active refresh tokens (`204`, auth)   |
| `GET`  | `/me`         | Current user (auth)                              |

Login response:

```json
{
  "accessToken": "eyJhbGciOi...",
  "accessTokenExpiresAt": "2026-12-12T12:15:00.000Z",
  "refreshToken": "4f2c...",
  "refreshTokenExpiresAt": "2027-01-11T12:00:00.000Z",
  "user": { "id": "ckx...", "username": "vitamed" }
}
```

Notes:

- Access and refresh tokens are standard **JWT**s (`HS256`, issuer `surgical-be`)
  with `type` claims (`access` / `refresh`) to prevent cross-use.
- Refresh-token sessions are stored in `refresh_tokens` keyed by the JWT `jti`.
- Refresh tokens are **rotated** on every refresh; the old one is revoked.
- Reusing an already-revoked refresh token revokes the user's whole session family.
- `inventory` and `invoices` routers are protected with `requireAuth`; the
  `/health` probes and the `/auth/login`, `/auth/refresh`, `/auth/logout`
  endpoints remain public.
- Protect any other router with `requireAuth`:

```ts
import { requireAuth } from "../middleware/require-auth.js";

invoiceRouter.use(requireAuth);
```

## Validation with Zod

Use the `validate` middleware to parse and sanitize `body`, `query` or `params`.
Parsed data replaces the original input, so subsequent middleware and handlers
receive coerced, validated values.

```ts
import { Router } from "express";
import { z } from "zod";

import { validate } from "../middleware/validate.js";

const createPatientSchema = z.object({
  name: z.string().min(1),
  age: z.coerce.number().int().min(0),
});

export const patientRouter = Router();

patientRouter.post(
  "/",
  validate({ body: createPatientSchema }),
  (req, res) => {
    const input = req.body as z.infer<typeof createPatientSchema>;
    res.status(201).json(input);
  },
);
```

Invalid input automatically returns `400`:

```json
{
  "error": {
    "code": "BAD_REQUEST",
    "message": "Validation failed",
    "details": [{ "path": "name", "message": "Too small: expected string to have >=1 characters", "code": "too_small" }]
  },
  "requestId": "..."
}
```

Then mount the router in `src/routes/index.ts`:

```ts
apiRouter.use("/patients", patientRouter);
```

## Logging

Winston writes human-friendly, colorized logs in development and JSON logs in
production. Log level is controlled by `LOG_LEVEL`. Every response carries an
`x-request-id` header (honouring an incoming one) that is included in access and
error logs and in JSON error bodies.

```ts
import { logger } from "./lib/logger.js";

logger.info("Something happened", { orderId: "abc" });
logger.error("Something failed", { error });
```

## Environment variables

| Variable       | Required | Default       | Description                                  |
| -------------- | -------- | ------------- | -------------------------------------------- |
| `DATABASE_URL` | yes      | –             | PostgreSQL connection string                 |
| `PORT`         | no       | `4000`        | HTTP port                                    |
| `NODE_ENV`     | no       | `development` | `development`, `test` or `production`        |
| `LOG_LEVEL`    | no       | `info`        | `error`…`silly`                              |
| `CORS_ORIGIN`  | no       | `*`           | Comma-separated allowed origins, or `*`      |
| `AUTH_USERNAME` | no      | `vitamed`     | Seeded single user's username                |
| `AUTH_PASSWORD` | no      | `vitamed@care`| Seeded single user's password                |
| `AUTH_SECRET`  | no       | dev secret    | HMAC secret for access tokens (16+ chars)    |
| `AUTH_ACCESS_TOKEN_TTL_MINUTES` | no | `15` | Access token lifetime in minutes          |
| `AUTH_REFRESH_TOKEN_TTL_DAYS`   | no | `30` | Refresh token lifetime in days            |

Environment variables are validated at startup by `src/config/env.ts`; the
process exits with a clear message if anything is missing or invalid.

## Deployment (Render + Vercel)

This repo includes `render.yaml` for the API. The frontend repo includes
`vercel.json` for the SPA.

### 1. Backend on Render

1. Push this repo (including `render.yaml`) to GitHub `main`.
2. In Render: **New → Blueprint**, connect `HardikRajBaral/surgical-BE`, and apply.
3. Set the secret environment variables when prompted:
   - `DATABASE_URL` — the existing Prisma Postgres connection string.
   - `AUTH_USERNAME` / `AUTH_PASSWORD` — production login credentials.
   - `CORS_ORIGIN` — your Vercel URL (use `*` for the first deploy, then tighten it).
   `AUTH_SECRET` is generated automatically by Render.
4. Render builds with `npm ci --include=dev && npm run build`, then runs
   `npm run db:deploy && npm run db:seed && npm start`, so migrations and the
   env user are applied on every boot.
5. Confirm `https://<service>.onrender.com/health` returns `200`.

> Free Render services spin down after inactivity; the first request can take
> ~50 seconds. Use a paid instance for production traffic.

### 2. Frontend on Vercel

1. In Vercel: **Add New → Project**, import `HardikRajBaral/surgical-Fe`.
2. Framework preset: **Vite**; build `npm run build`; output `dist`.
3. Add an environment variable:
   - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`
   (no trailing slash). This is baked in at build time.
4. Deploy. `vercel.json` rewrites all routes to `index.html` so deep links like
   `/login` and `/inventory` work.
5. Copy the Vercel production URL and set it as `CORS_ORIGIN` on Render, then
   redeploy the backend.

### 3. Verify

- `GET https://<api>/health` → `{"status":"ok",...}`
- `GET https://<api>/api/v1/invoices` without a token → `401`
- Open the Vercel URL, sign in, and check inventory/invoices load.
- Refresh the page while on `/inventory` to confirm the SPA rewrite works.

### Notes

- Never commit `.env`; Render/Vercel env vars are the production source of truth.
- `AUTH_PASSWORD` is re-hashed and upserted on each backend boot by `db:seed`.
- Rotate `AUTH_SECRET` to invalidate all existing access/refresh tokens.
- If you add a custom domain, update `CORS_ORIGIN` and `VITE_API_BASE_URL`.
