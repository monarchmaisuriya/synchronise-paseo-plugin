# Synchronise implementation plan

- Date: 2026-12-06 00:25
- Status: in progress, publication remaining; full, because synchronization writes stored files across machines
- Repos: synchronise-paseo-plugin. All named application paths below are new.
- Subagents: independent research and review only; implementation kept in one session.

## Context and problem

Keep projects local-first while enabling a remote working copy for phone use. Both hosts retain files; edits reconcile when the controller can reach both. Do not conflate this with exact provider-session migration or identical operating systems.

## Goals / Non-goals

Success: isolated round-trip test transfers edits in both directions and preserves recovery copies. Guardrail: conflicting edits produce no synchronization writes. Check at release, 2026-12-06. Non-goals: live process transfer, automatic credentials, native provider-session portability, distributed locking, copying Git internals, arbitrary unbounded repositories. The release must state these limits.

## What is true today

Installed CLI reports 0.19.1; generated package pins plugin SDK 0.19.1. Installed SDK server contract exposes handlers/settings/hooks, not arbitrary routed plugin calls. Public client exports support paired host access and destination navigation. [verified: generated package.json; node_modules/@getpaseo/plugin/dist/server/contracts.d.ts:11-51; public release links in research]

## Options considered

See companion research for SSH checkpoint worker, Mutagen and Syncthing. Selected SSH worker keeps initial deployment small and explicit but trades throughput and broad filesystem support for a testable bounded protocol.

## Decision

[decided] Implement manual sync and periodic catch-up, with stored baseline and no silent conflict winner. Exclude secrets, generated dependencies, .git and plugin state. Reject symlinks/special files and case collisions. Files deleted after a baseline may be deleted on the unchanged peer only with recovery copy. Bootstrap never removes unrelated files.

[decided] A pair binds canonical local/remote roots. Per-pair serialization and durable interrupted-operation state prevent automatic retries after partial writes. Do not claim process fencing: show that agents/terminals must be stopped before sync and refuse detected active source agents where the public surface permits checking. New-chat handoff is labelled as such.

[decided] Root configuration is trusted operator input; remote input must never select arbitrary local paths. SSH uses validated destination and argument-vector invocation, with host verification and noninteractive authentication. Never log secrets or copy daemon homes.

## Cost and scope

Estimate: one focused initial implementation and review cycle, not a validated full migration product. No historical estimate exists. Main risks: file loss, path escape, stale baseline and overclaimed continuity. Scope limited by explicit file/count/payload bounds. Abort publishing a stable release if tests fail; prerelease only until real host QA. No live environment modification.

## Design

New `server/engine.ts` owns scanning, reconciliation, recovery and validation. `server/worker.ts` exposes the same bounded operations over JSON stdin/stdout. `server/transport.ts` invokes Node locally for tests or via SSH remotely. `server/service.ts` owns pair state, previews, durable failure state and timers. `shared/contracts.ts` owns validated RPCs/settings. `client/screen.tsx` owns status/configuration/actions. Root entries register contributions only.

```text
UI -> validated RPC -> coordinator <-- new
                          |
                   baseline comparison
                     /          \
                local root    SSH worker -> remote root
                          |
                 verified checkpoint
```

1. Safe defaults: auto-sync disabled until pair creation; fixed 60-second interval when enabled; invalid/empty roots rejected; require absolute non-home roots; maximum 5,000 files, 8 MiB/file and 32 MiB snapshot payload; explicit errors on limits.
2. Contracts: new schema version 1 only, compatible initial release; mismatched worker version rejects.
3. Quality: unchanged trees no writes; conflict no writes; binary/executable round trips preserved; errors actionable.
4. Reliability: failed operation shown and persisted; no automatic uncertain-outcome retry. Recovery copies retained until manual cleanup. No zero-loss promise under machine failure; interrupted operations require manual inspection.
5. Threat model: SSH authenticates transport; validated roots and relative paths, no traversal/symlink writes, bounded input/output, no interpolated user shell code. Same-account local malicious writers are out of scope; normal concurrent writers detected through precondition checks.
6. Views: UI, coordinator and worker diagram above.
7. Observability: last result, time, counts, conflicts, error and operation state visible in UI; no file contents in logs.
8. Accessibility/data: React Native primitives, theme tokens, labelled controls, busy and error state, compact layout. No telemetry. Project bytes go only to configured SSH target. Recovery retention documented. Craft source: orchestrator design/impeccable/reference/craft-floor.md.
9. Experiments: no A/B test.
10. Missing: real server, provider credentials, attachment file access, actual supplied icon bytes and physical phone QA. Do not invent verification.
11. Edge cases: absent roots, identical paths, overlaps, conflicts, unsafe names, permission errors, concurrent sync, process failure, output overflow and offline hosts.
12. Leverage points: bootstrap, Mac edit, remote edit, deletion, conflict, interrupted operation tested through same engine entry point.
13. Margins: bounded prototype uses complete snapshots; reject beyond limits rather than truncate.
14. Growth: use chunked established sync engine before increasing limits; provider adapters require independent portability tests.

## Risks and mitigations

| Risk | Impact | Mitigation | Detection |
| --- | --- | --- | --- |
| Concurrent edits | Lost files | Three-way conflicts and precondition validation | Conflict/stale error |
| Partial apply | Diverged trees | Durable blocked state and recovery copies | Interrupted status |
| Wrong root | Unrelated files affected | Canonical absolute roots, protected-root rejection | Validation error |
| Secret transfer | Unintended disclosure | Fixed deny policy, no credential copying | Exclusion tests |
| Setup incompatibility | Remote task cannot run | Explicit environment recipe, no parity claim | Preflight/manual acceptance |

## Acceptance criteria

- Given a new pair, when preview runs, neither tree changes.
- Given a single-side edit, when sync completes, both copies match and baseline advances.
- Given different edits to the same file, when sync runs, neither version is overwritten.
- Given a deletion and unchanged peer, when sync completes, removed content remains recoverable.
- Given unsafe paths, symlinks or bounds exceeded, when scan/apply runs, it rejects before modifications.
- Given partial failure, when the timer runs again, it does not retry writes automatically.
- Given no remote server, local two-root worker integration still proves protocol and reconciliation, but is not labelled real-SSH verification.

## Rollout and rollback

Local synthetic fixtures, static/type checks, isolated plugin load where available, prerelease artifact, GitHub release and submission issue. Never enable on a live daemon. Abort on data-preservation test failure. Disable pair auto-sync to stop writes; preserve state and recovery copies; restore reviewed recovery files manually. No automatic rollback over user edits.

## Parts

| New path | Purpose |
| --- | --- |
| server/engine.ts, tests/engine.test.ts | File safety and reconciliation |
| server/worker.ts, server/transport.ts, tests/worker.test.ts | Bounded worker protocol |
| server/service.ts, shared/contracts.ts | Durable pair coordination |
| index.server.ts, index.client.tsx, client/screen.tsx | Paseo integration |
| README.md, OVERVIEW.md, assets/, package metadata | Setup, limits and publication |

### File engine
- [x] Implement safety, three-way decisions and recovery with failure-first tests. Targeted engine tests pass including counterexamples; remaining never-red tests covered by mutation probes where recorded in release evidence.

### Transport and coordinator
- [x] Implement worker protocol, configured peers, preview, manual sync and periodic catch-up. Two-root integration and failure-state tests pass; real SSH remains unverified.

### Paseo UI and handoff
- [x] Register host-aware screen and global action; configure roots/SSH; show state. Destination workspace/new-chat context uses public SDK. Typecheck and isolated plugin registration pass; UI render unavailable because QA daemon does not serve web UI.

### Ship
- [ ] Documentation, review, package verification, authorized commits/merge/push, prerelease and registry intake. Done: links exist and verification limits recorded. Registry approval is external and cannot be claimed complete.

## Independent check

Independent: present as is after applying 2 blocking and 2 must-verify specification fixes, applied not re-checked. One note fixed. Research premises pass; original plan architecture/completeness/recovery/verification/precision/readiness/quality/cost criteria required the clarifications below. No finding contested. Runtime evidence remains required before release.

### Reconciliation contract

| Local versus remote versus baseline | Decision |
| --- | --- |
| Equal current stamps including executable bit | No change |
| Only local changed | Copy local to remote, or remove remote with recovery if local deleted |
| Only remote changed | Copy remote to local, or remove local with recovery if remote deleted |
| Both changed differently, including delete/edit | Conflict; no application on either endpoint |
| First sync, file exists only on one side | Copy to missing side; absence is not deletion |
| First sync, both have different content at same path | Conflict |
| Proposed tree has case collision or file/directory obstruction | Reject entire plan |

Fixed exclusion policy is defined in the engine and documented in README. It matches named files, not arbitrary secret content. Excluded paths are neither transferred nor removed; an excluded child obstructing a directory replacement causes refusal. Symlinks and special files outside excluded paths cause refusal. Check each whole proposed tree and the union for portable-case collisions. Validate both endpoint preconditions before first project mutation, then recheck each target immediately before replacement. Without filesystem fencing there remains a concurrent-writer race after the last check; require both roots quiescent and do not claim universal writer detection.

### Durable operation and recovery contract

Persist operation UUID, roots, prior checkpoint, intended changes and recovery locations before requesting apply. A persisted operation without committed verified checkpoint is uncertain after restart. Prior baseline remains authoritative until both trees verify equal and checkpoint persists. Any failure blocks the pair and disables timer writes. Acknowledge means operator inspected roots and recovery copies; it retains prior baseline and permits a fresh conflict-checked reconciliation, not an automatic winning baseline. No edit/remove/recreate bypass; overlapping local roots and same-target remote roots are rejected. Corrupt state refuses startup. Timer/manual calls cannot overlap. Pair persistence is globally serialized.

### SSH and artifact contract

Use existing key-based SSH configuration with BatchMode, StrictHostKeyChecking and a connection deadline. Destination accepts hostname or user@hostname only; ports use SSH config aliases. The remote command consists of fixed Node flags and a base64-encoded trusted generated worker. Root and change data travel only over stdin. Node >=24 required on both endpoints. Build bundles worker as dependency-free ESM and embeds it in `server/worker-source.ts`; commit generated source so consumers need no build/install step. Worker runs in memory and leaves no executable installation behind. Protocol version mismatch rejects before apply. Whole operation deadline 120 seconds, output limit 48 MiB; termination after mutation is uncertain and blocks. Test packaged worker from a clean directory and exact launch argument construction, including hostile destination/root values. Real SSH remains an unverified release gate, so release is explicitly beta.

### Budget and cut order

Implementation budget: 90 minutes; verification/review/publication budget: 45 minutes, estimates without historical evidence. Cut optional new-chat convenience before safety, recovery and clean-artifact tests. If bounds cannot be verified, do not publish installable beta. If real remote/phone access is absent, publish only a clearly labelled beta with local evidence and no remote-readiness claim.

## Changes made

Repository initialized with README and first commit pushed; development branch created.
File engine, worker, coordinator, UI and optional text-context handoff implemented. No environment-replication or native-session claim. Isolated plugin loaded successfully in Paseo 0.19.1 on 127.0.0.1:6779, then QA daemon stopped. Live daemon not modified.
Implementation review fixes: initial beta reduced to one pair per controller; remote tree marker pinned; restored records validated atomically; failed catch-up settings cannot enable timer writes; expected stamps omit file bytes; total directory traversal bounded. 52 tests and typecheck pass. Full evidence and remaining checks: release-evidence.md.

## Open questions

No blocking user choices under autonomous direction. Exact session preservation, environment automation, real SSH and phone QA remain explicit capability gaps, not implementation assumptions.
