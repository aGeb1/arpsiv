# SCHEMA.md

## Overview
The backend uses PostgreSQL with 4 core tables:

1. `papers`
2. `paper_actions`
3. `feeds`
4. `feed_items`

It is **not** currently computing feed membership on-the-fly from `papers`; feed membership is materialized in `feed_items`.

---

## Table-by-table schema

## 1) `papers`
Primary store of arXiv metadata and optional vector embeddings.

Columns:
- `id text PRIMARY KEY` — arXiv paper id (e.g. `2403.12345`)
- `title text NOT NULL`
- `authors text NOT NULL` — JSON-stringified string[] (stored in text)
- `summary text NOT NULL`
- `summary_embedding vector(1024) NULL` — pgvector embedding for semantic search
- `published text NOT NULL`
- `arxiv_url text NOT NULL UNIQUE`
- `pdf_url text NULL`
- `categories text NOT NULL` — JSON-stringified string[] (stored in text)
- `created_at timestamp NOT NULL DEFAULT now()`

Notes:
- `authors` and `categories` are serialized JSON arrays in text columns, not native Postgres arrays/jsonb.

---

## 2) `paper_actions`
Per-user state for a paper.

Columns:
- `id integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY`
- `user_id text NOT NULL`
- `paper_id text NOT NULL REFERENCES papers(id) ON DELETE CASCADE`
- `is_saved boolean NOT NULL DEFAULT false`
- `is_hidden boolean NOT NULL DEFAULT false`
- `vote integer NOT NULL DEFAULT 0`
- `created_at timestamp NOT NULL DEFAULT now()`
- `updated_at timestamp NOT NULL DEFAULT now()`

Constraints:
- `UNIQUE(user_id, paper_id)` (`paper_actions_user_paper_unique`)

Notes:
- Current user identity is plain string (`userId`), defaulting to `"default"` in app logic.

---

## 3) `feeds`
User-defined feed metadata and YAML config snapshot.

Columns:
- `id text PRIMARY KEY`
- `user_id text NOT NULL`
- `name text NOT NULL`
- `query text NULL`
- `category text NULL`
- `config_yaml text NULL` (added in migration `0001_abandoned_shinobi_shaw.sql`)
- `created_at timestamp NOT NULL DEFAULT now()`
- `updated_at timestamp NOT NULL DEFAULT now()`

Notes:
- `config_yaml` is persisted alongside normalized fields (`name/query/category`).
- Migration 0001 backfills `config_yaml` from existing normalized columns.

---

## 4) `feed_items`
Materialized membership + triage status per feed-paper pair.

Columns:
- `id integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY`
- `feed_id text NOT NULL REFERENCES feeds(id) ON DELETE CASCADE`
- `paper_id text NOT NULL REFERENCES papers(id) ON DELETE CASCADE`
- `status text NOT NULL DEFAULT 'new'` (values used: `new`, `seen`, `dismissed`)
- `created_at timestamp NOT NULL DEFAULT now()`
- `updated_at timestamp NOT NULL DEFAULT now()`

Constraints:
- `UNIQUE(feed_id, paper_id)` (`feed_items_feed_paper_unique`)

Important behavior:
- This table is the current source for `GET /feeds/:id/papers`.
- Feed membership is explicitly inserted/removed during feed creation/update and ingestion/backfill flows.

---

## Relationships
- `paper_actions.paper_id -> papers.id` (many actions per paper, scoped by user)
- `feed_items.feed_id -> feeds.id`
- `feed_items.paper_id -> papers.id`
- `feeds` is user-owned via `feeds.user_id`

---

## How data is queried (read paths)

## `/papers`
Source: `papers` LEFT JOIN `paper_actions` (for current user)

Filtering:
- text fallback search (`ILIKE` on title/summary/authors) when no embedding query vector
- category filter via text `LIKE` against JSON-stringified categories
- hidden filtering via `paper_actions.is_hidden`
- saved-only filter via `paper_actions.is_saved`

Sorting:
- `latest`: by `published DESC`, then `created_at DESC`
- `relevant`: by vector distance `summary_embedding <=> query_embedding`

Pagination:
- limit/offset with `limit + 1` lookahead for `hasMore`

## `/papers/:id`
- Base row from `papers` + LEFT JOIN `paper_actions` for active user
- Related papers via raw SQL using pgvector nearest neighbors

## `/search`
- Wrapper around `/papers` logic with relevant sort

## `/categories`
- Reads up to 5000 rows from `papers.categories`
- Parses categories in app code and aggregates counts in JS (not SQL group-by)

## `/feeds`
- Reads from `feeds` by `user_id`
- Returns `configYaml` from stored `config_yaml`, or derived from normalized columns if null

## `/feeds/:id/papers`
Source: `feed_items` INNER JOIN `papers` LEFT JOIN `paper_actions` INNER JOIN `feeds`

Filtering:
- `feeds.id`, `feeds.user_id`, and `feed_items.status`

Sorting:
- `papers.published DESC`, `papers.created_at DESC`

---

## How data is written (write paths)

## Ingestion (`src/fetch.ts`)
For each arXiv entry:
1. Upsert `papers`
2. For each existing feed, evaluate match logic (`query/category`)
3. Insert matching `(feed_id, paper_id)` into `feed_items` with status `new` (`ON CONFLICT DO NOTHING`)

## Paper actions (`/papers/:id/action`, `/save`, `/hide`, `/vote`)
- Upsert into `paper_actions` on `(user_id, paper_id)`

## Feed create (`POST /feeds`)
1. Parse feed config from YAML or structured fields
2. Insert into `feeds` (`name/query/category/config_yaml`)
3. Load all papers, compute matches
4. Insert matching rows into `feed_items` with status `new`

## Feed update (`PUT /feeds/:id`)
1. Validate ownership (`feeds.user_id`)
2. Parse config
3. Update `feeds` normalized fields + `config_yaml`
4. Recompute matching paper IDs from all papers
5. Delete non-matching `feed_items` for this feed
6. Insert missing matching items as `new` (`ON CONFLICT DO NOTHING`)

## Feed paper status (`POST /feeds/:id/papers/:paperId/status`)
- Updates `feed_items.status` and `updated_at`

## Feed delete (`DELETE /feeds/:id`)
- Delete row in `feeds`; `feed_items` cascade-delete via FK

---

## YAML config behavior
- Parsing/validation lives in `src/feed-config.ts`
- Serialized with `Bun.YAML.stringify(...)`
- Current serializer may output flow-style YAML (JSON-like appearance)
- Canonical validated shape currently is:
  - `name: string` (required, non-empty)
  - `query: string | null`
  - `category: string | null`

---

## Current architectural implications
1. Feed membership is materialized (`feed_items`), not computed dynamically.
2. Feed triage status (`new/seen/dismissed`) is tied to rows in that same materialized table.
3. Updating a feed can remove and insert membership rows based on rematch.
4. Because membership and status are coupled in one table, rematching logic directly affects visible feed content.
