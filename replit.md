# Agent for Acquisitions 4.0 (ACQ/4.0)

Institutional real estate development and acquisitions underwriting workbench upgraded from ACQ/2.0 with reverse underwriting, multi-year DCF, debt-sizing constraints, LP/GP promote waterfalls, AI OM/Rent Roll/T-12 parsing and cross-document reconciliation, Dealpath-style pipeline governance, versioned Buy Box presets, and live-formula Excel (.xlsx) and IC Memo/LOI exports.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — API server (managed workflow: `artifacts/api-server: API Server`)
- `pnpm --filter @workspace/acquisitions-agent run dev` — Web workbench (managed workflow: `artifacts/acquisitions-agent: web`)
- `pnpm test` and `pnpm bench:portfolio` — development database only. See [portfolio benchmarks](docs/portfolio-performance.md) for methodology and limits.
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate React Query hooks and Zod schemas from `lib/api-spec/openapi.yaml`
- `pnpm --filter @workspace/db run push` — push Drizzle schema to PostgreSQL

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React 19, Vite 7, Tailwind CSS 4, Wouter, TanStack Query, Recharts, Framer Motion (`artifacts/acquisitions-agent/`)
- Backend: Express 5, Drizzle ORM, PostgreSQL, ExcelJS, OpenAI SDK via Replit AI Integrations (`artifacts/api-server/`)
- Contracts: OpenAPI 3.1 + Orval (`lib/api-spec/`, `lib/api-client-react/`, `lib/api-zod/`)

## Where things live

- `lib/api-spec/openapi.yaml` — OpenAPI contract (source of truth for endpoints and types)
- `lib/db/src/schema/acquisitions.ts` — PostgreSQL schema (`buy_boxes`, `deals`, `deal_documents`, `deal_comps`, `dd_checklist_items`)
- `artifacts/api-server/src/lib/underwritingEngine.ts` — Multi-year DCF, constraining debt sizing, LP/GP waterfall, scenarios, 2D sensitivity, reconciliation, cash flow cross-checks, IC Memo/LOI generator
- `artifacts/api-server/src/lib/documentParser.ts` — AI OM / Rent Roll / T-12 document extractor (`gpt-6.1-sol` via Replit AI Integrations with deterministic fallback)
- `artifacts/api-server/src/lib/excelExport.ts` — 6-tab live-formula `.xlsx` underwriting workbook generator
- `artifacts/api-server/src/routes/acquisitions.ts` — REST routes under `/api/*`
- `artifacts/acquisitions-agent/src/pages/` — Command Center (`/`), Pipeline (`/pipeline`), Deal Workbench (`/deals/:id`), Compare (`/compare`), Buy Boxes (`/buy-boxes`)
- `artifacts/ic-deck/` — Investment Committee slide deck for The Veranda at North Hills; figures are a static snapshot of the underwriting report (December 25, 2026) and do not update with the app

- `artifacts/api-server/src/lib/reverseUnderwriting.ts` — maximum whole-dollar bid, based on the active buy box and optional stricter deal minimums. The ACQ/3.0 film and deck are historical snapshots, not current price outputs.

## Investment committee controls

All workbench and API data require a verified Clerk identity bound to a database membership. The root landing page, authentication UI and health check are public. Separate static slide and video artifacts are **not** protected by the workbench. Inspect them separately before publishing. Sign-up and previous Clerk metadata alone do not grant access. Use a trusted operator shell in the desired environment:

`node artifacts/api-server/assign-committee.mjs <verified-email> admin primary`

This preauthorizes the administrator of the existing portfolio. The first verified use binds the account ID. A different firm slug (lowercase, 2–48 letters, numbers and hyphens, beginning with a letter) provisions an empty firm. Each email/account belongs to one firm. The shell also accepts analyst, reviewer, approver, viewer or remove. Re-running the same assignment is idempotent. Use Operations for subsequent members; no automatic invitation emails. Only operators may provision new firms. Development and production identities and assignments are separate. Do not copy development user IDs into production. Verify three real accounts before go-live. The signed register is app-level attribution, not a legal e-signature service.

Every portfolio query and update must include inFirm, every insert must use owned. Do not trust a firm from a request. Membership changes take effect on the next request. Audit events record route, actor, status, field names and selected financial changes, not raw uploads. Activity is application history, not tamper-proof external storage.

### Operational checks and recovery

- Run `pnpm --filter @workspace/scripts exec tsx --import ../artifacts/api-server/test-markdown.mjs --test ../artifacts/api-server/src/lib/access.test.ts ../artifacts/api-server/src/routes/isolation.test.ts` only in development. These use disposable firms and include transaction rollback; they do not perform disaster recovery or a live sign-in.
- Verify the managed production recovery window and scheduled backups in Database → Production → Settings → Advanced. Record a recent usable restore point and responsible operator. Do not infer backup availability from the app checklist. Never use live data for a drill. Test on a disposable non-production project with representative synthetic records and a confirmed restore point.
- For an incident, pause writes, establish the last good timestamp, confirm restore impact and obtain owner approval. For development use a checkpoint that includes database data. For production, use point-in-time recovery immediately before the unwanted change or an approved scheduled restore point. Restoring replaces database state, may remove later valid changes, and does not restore code. Reconcile code and schema compatibility, verify role revocations and access before reopening, compare property, document, audit and signature counts and DCF totals, record recovery time and data loss, then resume writes. See https://docs.replit.com/features/data-and-storage/data-recovery.

The analyst submits a retained snapshot, the reviewer recommends or returns, and an approver approves or returns. Blocked files may be submitted for feedback but cannot advance. Closing requires a fresh approval and an approver session. Committee records prevent deal deletion. Case JSON preserves inputs, policy, computed outputs, and checks, not an executable copy of old software. Bump the model version for material engine changes. Keep prior snapshot shapes readable when changing the API.

Run `pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/src/lib/committee/verifyWorkbook.ts <absolute-xlsx-path>` against the original A.CRE v2.5 model to verify the frozen cash flows and saved Excel results. The three Excel cases cover return math, not complete workbook equivalence. Two closed-form DCF deals test unfinanced and interest-only financing separately.

### DCF 12.0 compatibility

The corrected debt sizing and reconciliation rules change the case version. Open approvals signed on earlier versions require fresh submission, review and approval before closing. Historical snapshots retain their original inputs and results; do not rewrite them. A change in another deal's price updates displayed exposure but not a signature. The 35% market and 60% asset shares are advisory; buy-box count limits are binding and checked again at closing. The deal audit cross-checks rounded cash flows and financing; the committee's frozen Excel benchmarks are separate external references.

### Analyst notes and public data

See [audit closeout](docs/audit-closeout.md) for limits, operational policy and measurement scope. Run `pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/market.bench.ts` to time live public debt evidence only. Agency pricing is a dated model assumption, not an external quote. The analyst response is advisory. The review route accepts JSON or progress via `Accept: application/x-ndjson`; only validated notes are saved. Keep the HUD worker next to the built server module.
