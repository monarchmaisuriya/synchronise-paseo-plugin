# Existing project selection

Status: approved under autonomous execution. Scope: new pair local-project selection only; destination configuration and existing pairs unchanged.

## Need and decision

Replace free-form local name/path fields with searchable projects already registered on the selected Paseo host. Use public `paseo.projects.list()` returning `projects` with `projectId`, `projectDisplayName` and `projectRootPath`. [verified: installed SDK/protocol declarations, messages.d.ts:14228-14246; https://paseo.sh/docs/sdk/reference.md#clientprojects]

## Design and invariants

- Client queries ordinary project SDK; host-scoped cache, loading/error/empty states, explicit refresh. Never show a manual local-path fallback.
- Selection binds project ID plus read-only registered name/root. Server resolves fresh registry at save. Optional project ID added to input for compatible wire shape; legacy input without ID only accepted if name/root exactly matches a current registered project. New requests carry ID; mismatched selected root/name rejects.
- Server validation belongs at save boundary, not filesystem engine; service internals continue receiving validated resolved directories. Existing pair records do not require migration or retroactive registry membership.
- Search is local, name/path case-insensitive. Highlight selected row with explicit radio state. Continue/save disabled until selected project is present in latest successful list; refresh failure blocks setup completion. Preserve remote-step values on Back.
- No project creation or synchronization performed by list/search/select. Poll registry while setup open; refresh at save on server closes stale-list gap.

## Scope and risks

New shared project types, server selection resolver, client picker and controller query; update fixtures/tests and release metadata. No engine or persisted schema changes. Risk: project API shape drift, tested against installed 0.19.1. Exact root comes from registry but existing engine may reject unsupported protected roots, symlinks or oversized trees. UI explains selection does not guarantee sync compatibility. Cost: focused change; no new dependencies. Rollback beta.4, no data migration.

## Verification

- Unit: registered project accepted; arbitrary path, removed ID, stale root/name, legacy unmatched request rejected before service write.
- Controller: host list loading/errors and selected-host project query; save includes selected ID.
- Render: project choices present, manual name/path absent, empty state and search. Existing suite retained.
- Browser synthetic picker search/select, then server/review flow. Label captures synthetic fixtures.
- Full check, package check, PR/CI, merge, beta.5 release, managed Git update and registry PR comment.

## Progress

- [x] Implement and test: 87 tests and both TypeScript configs pass.
- [x] Review and verify: actual save handler and resolver reject unknown/removed selections and registry failures; controller selected-ID payload tested. Browser synthetic list search/selection verified Continue gating. Existing pairs unchanged.
- [ ] Publish and update installation

## Independent check

Independent review found no confirmed blocker, two must-verify items. Exact registered-name preservation fixed before normalization; regression added. Registered server handler and controller payload integration tests added. Applied, not rechecked. Readable project SDK fields verified against installed 0.19.1 declarations. Real registry listing is exercised by installed plugin after update; no live pair is created as QA.
