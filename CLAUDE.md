# CLAUDE.md — GexGrow (formerly GexPro)

Read and follow **AGENTS.md** (permanent rules) before any work. Then read, in order:
`docs/CLAUDE_CODE_TASK.md` (current task), `docs/PROGRESS.md`, `docs/DECISIONS.md`,
`docs/DESIGN_SYSTEM.md`, Appendix A of `docs/PHASE_1_PROMPT.md` (Cloudflare architecture),
`docs/PHASE_2_PROMPT.md`, and the images in `docs/reference/`.

Key facts:
- Product name: **GexGrow**. Company: Gexart Technologies (a unit of Gexart Ventures). Never rename Gexart / gexart.com.
- Domains come from ONE config value `APP_BASE_DOMAIN` (currently `gexgrow.com`): website at the root, software at `connect.`, admin at `admin.`, API at `api.`.
- 100% Cloudflare: Workers + Hono, D1 (global), one SQLite Durable Object per business, R2, KV, Queues, Cron. No VPS/Postgres/Redis/Docker.
- Money = integer paise. Every screen works at 360px. Light + dark mode.
- Work in small, tested increments. Run `pnpm lint && pnpm typecheck && pnpm test && pnpm build` before every commit.
