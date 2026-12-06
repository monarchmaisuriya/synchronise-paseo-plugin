# Synchronise task-focused interface

- Status: approved under autonomous direction; full, because user-facing actions handle synchronized data
- Scope: client presentation and development-only UI verification. Existing RPCs, storage and file-sync rules remain unchanged.

## Context and problem

The current screen renders setup, sync actions, verification and handoff in one long form, even after a pair exists. All actions have equal visual weight; previews are one text string; busy feedback does not identify the action. [verified: client/screen.tsx:21-38,69-123 at beta.3]

## Goals / Non-goals

Goal: setup completes in exactly three named stages; existing pair dashboard shows zero setup inputs and one emphasized preview action. Browser exercise must complete all three stages. Guardrail: zero server/RPC behavior changes and all prior safety tests pass. Check at beta.4 release, 2026-12-06. Non-goals: new sync engines, pair editing/removal, native-session migration, automatic environment replication, removing destination verification or recovery safeguards.

## What is true today

Public plugin theme supplies surface0/1/2, border, accent, accentForeground and status colors. UI primitives and Icon are public host exports. useRpc is bound to a contract. [verified: node_modules/@getpaseo/plugin/dist/contracts.d.ts:6-19; client/ui.d.ts:33-62; client/rpc-context.d.ts:15]

## Options considered

| Aspect | Reorganize one long form | State-based screen (selected) |
| --- | --- | --- |
| Mechanism | Typography and spacing only | Setup before pairing; focused dashboard afterward |
| Fit | Smallest diff | Matches one-pair beta and repeat sync task |
| Cost | Low | Moderate presentation refactor and UI fixtures |
| Gives up | Continues showing irrelevant forms | More explicit UI state |
| Evidence | Existing screen | Existing one-pair server constraint |
| Completeness | 5/10 | 8/10, actual phone QA still required |

## Decision

[decided] Preserve Paseo theme and React Native primitives. Keep controller logic separate from presentational components. Use explicit view states and named operation feedback. Render first-run steps (project, connection, review) with inline validation. Render paired dashboard with endpoint relationship, human status labels and primary Preview changes action. Structured three-column preview stacks on narrow screens. Only expose sync when pair ready; preview is advisory, never imply atomic approval. Optional advanced sections disclose handoff and details; safety notice remains beside sync controls. Recovery section appears only when blocked and requires explicit inspection acknowledgment. Destination verification remains required and visibly gates remote actions. Loading/query-error screens never show setup by mistake. Query refresh after failures prevents stale ready state.

## Cost and scope

Budget: 60 minutes implementation/verification, 20 minutes publication; estimate without historical evidence. Cut decorative extras before safety or tests. Risk: changed UI could enable wrong action; mitigate tested action-state helpers and real screen fixture browser checks. Rollback: reinstall beta.3; no data migration.

## Design

```text
Load pair state
  |-- loading/error -> explicit retry state
  |-- no pair -> guided setup -> save -> dashboard
  `-- paired -> endpoints + status -> preview -> synchronize
                          |-- blocked -> recovery instructions
                          `-- optional -> destination verification -> new-chat handoff
```

Safe defaults: retain no automatic sync on save. New UI helpers validate empty and malformed input locally; server validation remains authoritative. All new state transient. Compatible presentation change, no public contract changes. One named active operation disables competing controls. Query polling does not clear draft forms or preview; preview is cleared on sync and marked non-atomic. Paths wrap, controls minimum 44 pixels, keyboard focus state and labels supplied. Use theme status text with explicit words, never color alone. No telemetry. Development preview uses synthetic fixture data and host-boundary stubs only; not proof of SSH/phone behavior. Test desktop dark, phone dark, desktop light, empty and blocked states. Shared craft: design/ADAPTATIONS.md, impeccable/WORKFLOW.md, reference/mode-operate.md and reference/craft-floor.md. Source font/display-world rule not applied: host app design system controls typography.

Reliability: preserve actionable errors, last-known pair state and explicit retry. No retry of uncertain sync/handoff creation. Recovery and confirmation text retain all caveats. Observability: named busy text and completed operation summaries. Threat boundary unchanged; transcript disclosure remains beside handoff action. Existing server safety tests remain mandatory. No experiment or new auth/data schema. Missing: actual native phone and real remote server access; browser fixture evidence is labelled.

## Risks and mitigations

| Risk | Mitigation | Detection |
| --- | --- | --- |
| Setup shown during loading | Dedicated states | UI fixture test |
| Busy action duplicated | Synchronous pending ref plus disabled controls | Control tests/review |
| Sync failure leaves stale ready UI | Invalidate query in finally | Existing server state remains authoritative |
| Preview mistaken for guaranteed plan | Explicit re-scan note | Render check |
| Host verification bypass | Shared eligibility helper and handler checks | Unit tests |

## Acceptance criteria

- Empty state presents guided setup and inline errors; no raw validator dump for normal missing fields.
- Existing pair hides creation form and shows status, both endpoint paths and last sync.
- Preview separates updates toward this host, toward server and conflicts; long paths wrap; no content truncation without disclosure.
- Blocked state offers recovery guidance, disables sync and requires explicit inspection acknowledgment.
- Remote actions remain disabled with explanation until configured and verified.
- Dark/light desktop and compact fixture renders have no horizontal overflow or console errors.

## Rollout and rollback

Run existing and UI tests/typecheck, render actual component with synthetic host-boundary fixtures, publish beta.4 through PR/CI, update managed Git installation without restart, update registry PR with real fixture screenshots labelled as such. No pair changes or synchronization during QA. Abort on safety test regressions. Roll back to prior Git release if client load fails.

## Parts

| New/changed path | Reason |
| --- | --- |
| client/screen.tsx | Keep SDK/RPC operations, bind presentation state |
| client/interface.tsx | Themed native presentation and task flow |
| client/view-state.ts, tests/view-state.test.ts | Input and action eligibility rules |
| scripts/preview-*, tests/interface.test.ts | Actual screen development fixtures, render verification |
| package metadata, README, OVERVIEW, CHANGELOG, assets | Version, UX docs and actual fixture screenshots |

- [x] Implement and test setup/action rules. Tests demonstrate invalid and unsafe states disabled.
- [x] Implement task-focused view. Static checks and 77 tests pass.
- [x] Verify renders and review. Desktop/compact/light/blocked evidence; missing native QA named.
- [ ] Commit, merge, prerelease, Git update and registry comment. Done: exact installed revision running.

## Independent check

Independent plan pass found four must-verify areas: host isolation, preview freshness, failed refresh state and asynchronous orchestration. All applied, not rechecked in another plan round. Subsequent independent code review reproduced offline pending-query setup visibility; fixed using isPending and added a mounted-controller regression. Lifecycle continuation policy fixed to stop before next mutation after unmount; seven awaited-boundary tests pass. First-sync handoff remains possible without an earlier checkpoint. No contested finding.

## Changes made

Separated controller from native presentation, guided first-run setup, structured dashboard, previews, recovery and disclosed advanced sections. Scoped query/controller by host ID, invalidated stale preview ownership, guarded duplicate actions and refresh failures. Added 14 actual-controller boundary tests plus native-web static rendering and input-state tests. 77 tests pass. Browser setup interaction completed; 390px compact measurement found zero overflow; light fixture console had zero errors. Captures label synthetic example data and host stubs. No server or shared RPC source changed.

## Open questions

None under autonomous direction. Actual native runtime QA remains a named limit.
