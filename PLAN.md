# Plan: YAML-defined, editable feed options in the frontend

## Goal
Move feed option configuration to user-editable YAML files (edited in-browser), so feed definitions can be created and updated after initial creation while preserving current feed attributes.

## Scope
- Frontend UX for creating/editing feed configs as YAML
- Backend support for storing/loading/updating YAML-backed feed configs
- Backward-compatible migration from current `feeds` attributes

## Proposed data model
1. Keep existing canonical feed attributes (`name`, `query`, `categories`, etc.) for compatibility.
2. Add a YAML source field (e.g. `feeds.configYaml` as text) that mirrors those attributes.
3. Define one canonical schema for feed config (Zod + TypeScript type) and use it for:
   - YAML validation
   - conversion to DB fields
   - frontend form/editor defaults

## Backend plan
1. **Schema + migration**
   - Add `configYaml` (text, nullable initially) to `feeds`.
   - Backfill existing rows by serializing current feed attributes to YAML.
2. **Validation + parsing**
   - Add a shared parser/validator for YAML -> `FeedConfig` (safe errors with line/field hints).
   - Add serializer for `FeedConfig` -> YAML.
3. **API updates**
   - Extend feed create/update endpoints to accept either structured fields or YAML payload.
   - Return both parsed attributes and raw YAML for editor round-tripping.
   - Add explicit update endpoint for YAML edits (or unify into PUT `/feeds/:id`).
4. **Matching consistency**
   - Use parsed config everywhere feed matching is performed (create, fetch ingest, backfill) so behavior is consistent.

## Frontend plan
1. **Editor UX**
   - Add YAML editor panel/modal for feed create + edit.
   - Start from generated template populated with current feed attributes.
   - Show inline validation errors from backend (and optional client pre-validate).
2. **Create flow**
   - “New feed” opens YAML template.
   - Save sends YAML to backend; backend returns normalized config + feed.
3. **Edit flow**
   - Existing feed can be reopened in YAML editor and updated post-creation.
   - Preserve unknown keys/comments where possible (or document normalization if not).
4. **Safety UX**
   - Dirty-state prompt, reset-to-template, and YAML examples/help text.

## Migration strategy
1. Introduce YAML support without breaking existing clients.
2. Backfill all feeds with generated YAML.
3. Switch frontend to YAML-first editing.
4. Optionally deprecate direct structured field editing later.

## Testing checklist
- Parse/validate success for valid YAML configs.
- Clear errors for malformed YAML / schema violations.
- Round-trip stability: attributes -> YAML -> attributes.
- Feed matching parity before/after migration.
- End-to-end create/edit feed via YAML in UI.

## Risks / decisions to resolve
- Whether YAML is canonical source of truth or derived representation.
- Comment/order preservation requirements in editor saves.
- How strict schema evolution should be for future feed options.
- Whether to store one YAML blob in DB or actual files on disk/object storage.

## Suggested implementation order
1. Add schema + parser/serializer utilities.
2. Add DB column + migration + backfill.
3. Update API create/update/read contract.
4. Build frontend YAML create/edit UI.
5. Verify matching behavior and add regression tests.
