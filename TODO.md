# TODO

## Testing
- [ ] Add unit tests for backend utilities and shared logic
- [ ] Add integration tests for API routes
- [ ] Add frontend component tests

## Bugs
- [ ] `createEffect` wrapping `fetchPapers()` doesn't read reactive signals (query, sort, category, selectedFeedId, feedStatus) — changing filters won't refetch
- [ ] Feed matching inconsistency: `fetch.ts` and feed creation do single-substring matching, but `backfill_feeds.ts` splits keywords with OR logic — unify into a shared function

## Tech Debt
- [ ] Hardcoded DB credentials in `db/utils.ts` — use env vars
- [ ] `/categories` endpoint aggregates up to 5000 rows in JS — should be a SQL `GROUP BY`
- [ ] Frontend is a single monolithic component (`App.tsx` ~300 lines) — extract smaller components
- [ ] `frontend/src/utils.ts` is empty — remove or populate
- [ ] No proper error handling — errors swallowed, console.error'd, or thrown as raw strings
- [ ] No user-facing error recovery
- [ ] Resolve long-term source-of-truth conflict risk between YAML feed configs and normalized feed columns in DB

## Features
- [ ] Authentication / authorization (currently just a `"default"` userId string)
- [ ] Pagination UI (backend supports offset/limit/hasMore but frontend doesn't use it)
- [ ] Proper database population script for bulk ingestion
- [ ] Support for other preprint repositories
- [ ] RSS / mailing list integrations for feeds
- [ ] Automated API documentation
