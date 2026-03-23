# Plan: Remove `feed_items` and compute feed membership from `papers`

## Goal
Eliminate the `feed_items` materialized membership table and derive feed results directly from `papers` + feed config (`feeds.query`, `feeds.category`, `config_yaml`).

## Why
- Avoid synchronization bugs between feed config and cached membership rows.
- Make feed edits instantly reflected without rematch backfills.
- Simplify ingestion by removing feed-item writes from ingest path.

## Scope for this revision
1. Backend-first refactor (schema + routes + matching/query logic).
2. Keep frontend API contract stable enough to continue frontend YAML work.
3. Preserve feed status behavior (`new`, `seen`, `dismissed`) via a replacement status mechanism.

## Proposed data model change
1. **Drop `feed_items`** table.
2. Add a new table for per-user per-feed per-paper triage status (or extend `paper_actions` in a follow-up):
   - suggested now: `feed_paper_status` with unique `(user_id, feed_id, paper_id)`
   - fields: `status`, timestamps
3. Keep `feeds` as config metadata source (`name/query/category/config_yaml`).

## Query strategy
- `GET /feeds/:id/papers` becomes:
  1) validate feed ownership
  2) build paper match predicates from feed config
  3) left join user paper actions + feed status table
  4) apply status filter semantics (`new` = no status row or explicit `new`)
  5) order by publish date / created_at

## Route changes
1. `POST /feeds`
   - insert feed only (no backfill loop over all papers)
2. `PUT /feeds/:id`
   - update feed config only (no membership delete/insert)
3. `POST /feeds/:id/papers/:paperId/status`
   - upsert into replacement status table

## Ingestion changes
- Remove feed-matching writes from `fetch.ts`.
- Ingest should only upsert `papers` (and embeddings if enabled).

## Migration plan
1. Add replacement status table.
2. Backfill status rows from `feed_items`.
3. Switch reads/writes to new query model.
4. Drop `feed_items` table in a final migration.

## Tests
- Unit: shared feed matching predicate builder.
- API integration:
  - feed create/edit no longer requires rematch side effects
  - status updates still work
  - `/feeds/:id/papers` reflects feed edits immediately
- Migration test/manual verification for feed status preservation.

## Risks
- Query performance after removing materialization.
- Defining exact `new` semantics when no status row exists.
- Potential temporary dual-write/read complexity during migration.
