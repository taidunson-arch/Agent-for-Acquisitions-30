# Agent for Acquisitions 4.0 (ACQ/4.0)

Institutional real estate development and acquisitions underwriting workbench upgraded from ACQ/2.0 with reverse underwriting, multi-year DCF, debt-sizing constraints, LP/GP promote waterfalls, AI OM/Rent Roll/T-12 parsing and cross-document reconciliation, Dealpath-style pipeline governance, versioned Buy Box presets, and live-formula Excel (.xlsx) and IC Memo/LOI exports.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — API server (managed workflow: `artifacts/api-server: API Server`)
- `pnpm --filter @workspace/acquisitions-agent run dev` — Web workbench (managed workflow: `artifacts/acquisitions-agent: web`)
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
- `artifacts/api-server/src/lib/underwritingEngine.ts` — Multi-year DCF, constraining debt sizing, LP/GP waterfall, scenarios, 2D sensitivity, reconciliation, 7-metric audit, IC Memo/LOI generator
- `artifacts/api-server/src/lib/documentParser.ts` — AI OM / Rent Roll / T-12 document extractor (`gpt-6.1-sol` via Replit AI Integrations with deterministic fallback)
- `artifacts/api-server/src/lib/excelExport.ts` — 6-tab live-formula `.xlsx` underwriting workbook generator
- `artifacts/api-server/src/routes/acquisitions.ts` — REST routes under `/api/*`
- `artifacts/acquisitions-agent/src/pages/` — Command Center (`/`), Pipeline (`/pipeline`), Deal Workbench (`/deals/:id`), Compare (`/compare`), Buy Boxes (`/buy-boxes`)
- `artifacts/ic-deck/` — Investment Committee slide deck for The Veranda at North Hills; figures are a static snapshot of the underwriting report (December 25, 2026) and do not update with the app

- `artifacts/api-server/src/lib/reverseUnderwriting.ts` — maximum whole-dollar bid, based on the active buy box and optional stricter deal minimums. The ACQ/3.0 film and deck are historical snapshots, not current price outputs.
