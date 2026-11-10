# GexGrow — Business Operating System

All-in-one business operating system for Indian small businesses (billing, POS, restaurant, inventory, accounting, CRM, commerce, HR).
Made by **Gexart Technologies (a unit of Gexart Ventures), Kolkata, India**.

100% Serverless on Cloudflare (Workers, Durable Objects, D1, R2, KV, Queues). No VPS, no Docker.

---

## Architecture & Ports

| App / Package | Domain | Stack | Local Port |
|---|---|---|---|
| `apps/api` | `api.gexgrow.com` | Cloudflare Workers + Hono + Drizzle ORM | **8787** (configurable via `API_PORT` or `--port`) |
| `apps/app` | `connect.gexgrow.com` | Vite + React + React Router + TanStack Query + Tailwind | **5173** |
| `apps/admin` | `admin.gexgrow.com` | Vite + React + React Router + TanStack Query + Tailwind | **5174** |
| `apps/web` | `gexgrow.com` | Astro (static) + React islands | **4321** |
| `packages/ui` | – | Shared components + design tokens (shadcn/ui, Tailwind, lucide) | – |
| `packages/shared` | – | GST math, Decimal/INTEGER converters, zod schemas, types | – |
| `packages/config` | – | Shared TypeScript, ESLint, and Tailwind configurations | – |

---

## Quick Start (One Command)

```bash
# 1. Install dependencies
pnpm install

# 2. Start all apps in local dev mode (default API port: 8787)
pnpm dev
```

To configure or override the API port (e.g. if 8787 is used by another service):
```bash
# Set API_PORT for the Vite proxies and run with custom port
API_PORT=8788 pnpm dev
```

All 4 applications boot simultaneously:
- **API Worker**: [http://localhost:8787/api/health](http://localhost:8787/api/health) (or configured port)
- **App (Connect)**: [http://localhost:5173](http://localhost:5173) (proxies `/api` to the API port)
- **Admin**: [http://localhost:5174](http://localhost:5174) (proxies `/api` to the API port)
- **Marketing Site**: [http://localhost:4321](http://localhost:4321)

---

## Testing & Quality Assurance

```bash
# Run unit & logic tests
pnpm test

# Run TypeScript typechecks across the monorepo
pnpm typecheck

# Run linter
pnpm lint
```

---

## Deployment (Cloudflare)

```bash
# Deploy to Cloudflare Staging
pnpm deploy:staging

# Deploy to Cloudflare Production
pnpm deploy
```

