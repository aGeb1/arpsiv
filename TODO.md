# TODO

## Testing
- [ ] Add fuller integration coverage for paper/search/filter combinations
- [ ] Add frontend component/UI tests for feed config editor flows
- [ ] Add migration verification tests for feed/status schema transitions

## Tech Debt
- [ ] Hardcoded DB credentials in `backend/src/db/utils.ts` — move to env vars
- [ ] `/categories` endpoint aggregates in JS — replace with SQL `GROUP BY`
- [ ] Split frontend `App.tsx` into focused components
- [ ] Improve API error model consistency (shape/status/messages)
- [ ] Resolve long-term source-of-truth conflict risk between YAML config text and normalized feed columns
- [ ] Decide whether to keep YAML output style or enforce human-friendly block formatting

## Product / Features
- [ ] Authentication/authorization (replace plain `userId`)
- [ ] Pagination UI controls in frontend
- [ ] Better ingest/bootstrap scripts for larger datasets
- [ ] Additional preprint providers beyond arXiv
- [ ] RSS/mailing-list integrations for feeds
- [ ] Automated API docs
