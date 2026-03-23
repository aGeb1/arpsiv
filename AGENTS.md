# AGENTS.md — arψiv

## Project Overview
arψiv is an arxiv-sanity-style research paper triage app. It ingests papers from arXiv, generates vector embeddings (via Ollama/qwen3-embedding), stores them in pgvector, and serves them through an Elysia API + SolidJS frontend. Users can search, filter by category, save/hide/vote on papers, and manage custom feeds with inbox-style triage.

## Tech Stack
- **Runtime:** Bun (monorepo with workspaces: `frontend/`, `backend/`)
- **Backend:** Elysia (Bun-native web framework), Drizzle ORM, PostgreSQL 16 + pgvector, Zod validation
- **Frontend:** SolidJS, Vite, Eden treaty client (type-safe API calls from Elysia types)
- **Embeddings:** Ollama (`qwen3-embedding:0.6b`, 1024 dims)
- **Formatting:** Biome (`biome.json` at root)
- **VCS:** jj (Jujutsu), not git (use `jj` commands)
- **License:** AGPL-3.0

## Repository Layout
```
├── backend/
│   ├── src/
│   │   ├── index.ts          # Elysia app entry, /categories + /health endpoints, mounts route modules
│   │   ├── types.ts           # Zod schemas & TS types (Paper, PaperListItem, PaperDetail, Feed, etc.)
│   │   ├── utils.ts           # Shared helpers (rowToPaperListItem, parseJsonStringArray, clampVote, normalizeUserId)
│   │   ├── fetch.ts           # CLI script: ingests papers from arXiv API, generates embeddings, populates feed_items
│   │   ├── routes/
│   │   │   ├── papers.ts      # GET /papers (list+search), GET /papers/:id (detail+related), GET /search
│   │   │   ├── actions.ts     # POST /papers/:id/action|save|hide|vote — user action upserts
│   │   │   └── feeds.ts       # CRUD /feeds, GET /feeds/:id/papers, POST .../status
│   │   └── db/
│   │       ├── schema.ts      # Drizzle schema: papers, paper_actions, feeds, feed_items
│   │       ├── utils.ts       # DB connection (postgres.js), Ollama client, generateEmbedding()
│   │       ├── migrate.ts     # Drizzle migration runner
│   │       └── backfill_feeds.ts  # One-off script to backfill feed_items for existing papers
│   ├── drizzle/               # Generated SQL migrations
│   ├── drizzle.config.ts
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx            # Main SolidJS app — three-panel layout (feeds, paper list, detail)
│   │   ├── App.css            # All styles (single file, custom properties)
│   │   ├── index.tsx          # SolidJS render entry
│   │   └── utils.ts           # (empty)
│   ├── index.html
│   ├── vite.config.ts
│   └── package.json
├── docker-compose.yaml        # pgvector/pgvector:pg16 container
├── biome.json                 # Formatter/linter config
├── package.json               # Root workspace config, scripts: migrate, fetch, dev
└── README.md
```

## Key Patterns & Conventions
- **Planning docs convention.** `TODO.md` is for longer-term roadmap/debt; `PLAN.md` is for per-revision implementation plans.
- **No auth yet.** User identity is a plain string (`"default"`) passed as query/body param `userId`.
- **JSON-in-text columns.** `authors` and `categories` are stored as JSON-stringified arrays in `text` columns; parsed at read time via `parseJsonStringArray()`.
- **Vector search.** Similarity = `1 - (embedding <=> query_embedding)` using pgvector cosine distance. The `<=>` operator is cosine distance.
- **Feed matching.** When papers are ingested (`fetch.ts`) or feeds created (`feeds.ts`), papers are matched to feeds by category inclusion + keyword substring search (title/summary/authors). The backfill script uses OR logic across space/comma-separated keywords; the fetcher and feed creation use the raw query as a single substring.
- **Eden treaty.** The frontend imports the backend's `App` type and uses `treaty<AppType>` for fully typed API calls. The backend exports `App` and types from `index.ts`.
- **Elysia route validation.** Routes use `t.Object()` (TypeBox) for query/body/params validation inline.

## Database Schema (4 tables)
- `papers` — id (arXiv ID), title, authors (JSON text), summary, summary_embedding (vector 1024), published, arxiv_url, pdf_url, categories (JSON text)
- `paper_actions` — per-user actions on papers (isSaved, isHidden, vote ∈ {-1,0,1}), unique on (userId, paperId)
- `feeds` — user-defined feeds with optional query string and category filter
- `feed_items` — join table linking feeds to papers with status (new/seen/dismissed)

## Running
```bash
bun install
docker compose up -d
bun run migrate
ollama pull qwen3-embedding:0.6b  # needs Ollama running
bun run fetch                      # ingest papers (env: ARXIV_QUERY, ARXIV_MAX_RESULTS, etc.)
bun run dev                        # starts backend:3000 + frontend:5173 concurrently
```

## Environment Variables (fetch.ts)
- `ARXIV_QUERY` — arXiv search query (default: `cat:cs.LG`)
- `ARXIV_MAX_RESULTS` — max papers to ingest (default: 1000)
- `ARXIV_BATCH_SIZE` — papers per API page (default: 200)
- `ARXIV_REQUEST_DELAY_MS` — rate-limit delay (default: 3100ms)
- `ARXIV_SKIP_EMBEDDINGS` — set to `1` to skip embedding generation
- `ARXIV_USER_AGENT` — User-Agent header for arXiv API

## DB Connection (hardcoded in db/utils.ts)
host=localhost, port=5432, database=my_database, user=user, password=password

## Known Issues & Debt (from README + commit history)
- **No tests at all.** Latest commit message: "maybe if i implement unit tests i'll find everything wrong with the codebase"
- **No proper error handling.** Errors are console.error'd or thrown as raw strings.
- **No real auth/authz.** userId is a plain string, no sessions or tokens.
- **Feed matching inconsistency.** `fetch.ts` and `feeds.ts` POST do single-substring matching on the query field, but `backfill_feeds.ts` splits on whitespace/commas and uses OR logic. These should be unified.
- **Hardcoded DB credentials** in `db/utils.ts` (no env vars).
- **`/categories` scans up to 5000 rows** and aggregates in JS — should be a SQL query.
- **Frontend is a single monolithic component** (`App.tsx` ~300 lines). No component extraction yet.
- **`frontend/src/utils.ts` is empty.**
- **`createEffect` for fetchPapers** has no explicit dependency tracking — it fires on mount but won't re-fire on signal changes to query/sort/category/feed/status since those signals aren't read inside it.
- **No pagination UI** despite backend supporting offset/limit/hasMore.
