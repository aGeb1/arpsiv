# AGENTS.md — arψiv

## Project Overview
arψiv is an arXiv-sanity-style research paper triage app. It ingests papers from arXiv, generates vector embeddings (Ollama/qwen3-embedding), stores them in pgvector, and serves them through an Elysia API + SolidJS frontend.

Users can search, filter by category, save/hide/vote on papers, and manage custom feeds with inbox-style triage.

## Tech Stack
- **Runtime:** Bun (workspaces: `frontend/`, `backend/`)
- **Backend:** Elysia, Drizzle ORM, PostgreSQL 16 + pgvector, Zod
- **Frontend:** SolidJS + Vite + Eden treaty client
- **Embeddings:** Ollama (`qwen3-embedding:0.6b`, 1024 dims)
- **Formatting:** Biome
- **VCS:** jj (Jujutsu)

## Repository Layout
```
├── backend/
│   ├── src/
│   │   ├── index.ts               # Elysia app entry, /categories + /health
│   │   ├── types.ts               # Zod schemas & TS types
│   │   ├── utils.ts               # Shared helpers
│   │   ├── fetch.ts               # arXiv ingestion script (papers only)
│   │   ├── feed-config.ts         # YAML config parsing/serialization
│   │   ├── feed-payload.ts        # API payload -> feed config resolver
│   │   ├── feed-matching.ts       # Shared feed matching logic
│   │   ├── routes/
│   │   │   ├── papers.ts
│   │   │   ├── actions.ts
│   │   │   └── feeds.ts
│   │   └── db/
│   │       ├── schema.ts          # papers, paper_actions, feeds, feed_paper_status
│   │       ├── utils.ts           # DB + Ollama clients
│   │       ├── migrate.ts
│   │       └── backfill_feeds.ts  # obsolete marker script
│   ├── drizzle/
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── App.css
│   │   └── feed-config-text.ts    # frontend config text builder
│   └── tests/
│       └── feed-config-text.test.ts
├── SCHEMA.md
├── TODO.md
└── README.md
```

## Key Patterns & Conventions
- **Planning docs convention.** `TODO.md` is long-term roadmap/debt; `PLAN.md` is per-revision planning (and may be deleted between efforts).
- **No auth yet.** User identity is still plain string `userId` (default `"default"`).
- **JSON-in-text columns.** `authors` and `categories` in `papers` are JSON-stringified arrays in `text`.
- **Vector search.** Similarity uses pgvector cosine distance via `<=>`.
- **Feed membership model (current).** Membership is dynamic from `papers` + feed config (`feeds.query`, `feeds.category`).
- **Feed triage model.** Per-user feed-specific status is stored in `feed_paper_status`.
- **Feed config model.** API accepts `configYaml`; backend validates/normalizes and stores both YAML (`config_yaml`) and normalized columns (`name/query/category`).
- **Eden treaty.** Frontend uses backend `App` types for type-safe requests.

## Database Schema (current)
- `papers`
- `paper_actions`
- `feeds`
- `feed_paper_status`

See `SCHEMA.md` for full details.

## Running
```bash
bun install
docker compose up -d
bun run migrate
ollama pull qwen3-embedding:0.6b
bun run fetch
bun run dev
```

## Environment Variables (fetch.ts)
- `ARXIV_QUERY`
- `ARXIV_MAX_RESULTS`
- `ARXIV_BATCH_SIZE`
- `ARXIV_REQUEST_DELAY_MS`
- `ARXIV_SKIP_EMBEDDINGS`
- `ARXIV_USER_AGENT`

## Current constraints / known debt
- No real auth/session model yet.
- DB credentials are still hardcoded in `backend/src/db/utils.ts`.
- `/categories` still aggregates in JS instead of SQL `GROUP BY`.
- Frontend still centered in a single `App.tsx` component.
- YAML formatting/round-trip UX may diverge from backend serialization style over time.
