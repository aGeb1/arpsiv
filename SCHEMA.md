# SCHEMA.md

## Overview
Current PostgreSQL schema has 4 tables:

1. `papers`
2. `paper_actions`
3. `feeds`
4. `feed_paper_status`

Feed membership is now **computed dynamically** from `papers` + feed config (`feeds.query`, `feeds.category`) instead of stored in a membership table.

---

## 1) `papers`
Canonical paper records + optional embeddings.

Columns:
- `id text PRIMARY KEY`
- `title text NOT NULL`
- `authors text NOT NULL` (JSON-stringified array)
- `summary text NOT NULL`
- `summary_embedding vector(1024) NULL`
- `published text NOT NULL`
- `arxiv_url text NOT NULL UNIQUE`
- `pdf_url text NULL`
- `categories text NOT NULL` (JSON-stringified array)
- `created_at timestamp NOT NULL DEFAULT now()`

---

## 2) `paper_actions`
Per-user global actions on papers.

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
- `UNIQUE(user_id, paper_id)`

---

## 3) `feeds`
User-owned feed metadata + YAML source.

Columns:
- `id text PRIMARY KEY`
- `user_id text NOT NULL`
- `name text NOT NULL`
- `query text NULL`
- `category text NULL`
- `config_yaml text NULL`
- `created_at timestamp NOT NULL DEFAULT now()`
- `updated_at timestamp NOT NULL DEFAULT now()`

---

## 4) `feed_paper_status`
Per-user per-feed per-paper triage status.

Columns:
- `id integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY`
- `user_id text NOT NULL`
- `feed_id text NOT NULL REFERENCES feeds(id) ON DELETE CASCADE`
- `paper_id text NOT NULL REFERENCES papers(id) ON DELETE CASCADE`
- `status text NOT NULL DEFAULT 'new'` (`new`, `seen`, `dismissed`)
- `created_at timestamp NOT NULL DEFAULT now()`
- `updated_at timestamp NOT NULL DEFAULT now()`

Constraints:
- `UNIQUE(user_id, feed_id, paper_id)`

---

## Query behavior

### `/papers`
- Source: `papers` LEFT JOIN `paper_actions` for current user.
- Supports text/vector search, category filter, saved/hidden filters, pagination.

### `/papers/:id`
- Fetches one paper (+ user action) and related papers via pgvector nearest-neighbor query.

### `/feeds`
- Source: `feeds` filtered by `user_id`.
- Returns stored `config_yaml` (or derived YAML when missing).
- Frontend currently edits `configYaml` text and posts it back; backend treats YAML as input and persists normalized columns too.

### `/feeds/:id/papers`
- Validates feed ownership.
- Builds dynamic predicates from feed config:
  - category filter against `papers.categories`
  - query filter against `title/summary/authors`
- LEFT JOINs:
  - `paper_actions` (user actions)
  - `feed_paper_status` (feed triage status)
- Status filter semantics:
  - `new`: no status row OR status=`new`
  - `seen`/`dismissed`: explicit status row required

---

## Write behavior

### Ingestion (`fetch.ts`)
- Upserts `papers` only.
- No feed membership writes.

### Feed create/update
- Updates `feeds` metadata and `config_yaml`.
- No rematch membership table writes.
- `matchedCount` is computed dynamically from current papers.

### Feed paper status update
- Upsert into `feed_paper_status` keyed by `(user_id, feed_id, paper_id)`.

---

## Migration notes
- `0001_abandoned_shinobi_shaw.sql`: adds/backfills `feeds.config_yaml`.
- `0002_silent_graymalkin.sql`:
  - creates `feed_paper_status`
  - backfills from legacy `feed_items` joined with `feeds.user_id`
  - drops `feed_items`
