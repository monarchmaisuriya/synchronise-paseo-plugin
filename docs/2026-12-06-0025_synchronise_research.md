# Synchronise implementation research

- Date: 2026-12-06 00:25
- Status: decided
- Mode: explore options
- Question: How can a Paseo plugin synchronize selected projects between a Mac and a hosted server without making the server the permanent primary machine?
- Constraints: Public Paseo 0.19.1 plugin APIs; local-first; no writes to existing live daemons; preserve conflicting versions; expose unsupported chat/environment behavior.
- Decision it feeds: Initial implementation architecture. Decision authority: delegated autonomous implementation. Out of scope: universal provider-native session migration and live process migration.

## Options: Synchronize projects and continue work remotely

**Bottom line:** Implement bounded, checkpointed bidirectional file synchronization through an SSH worker, with preview and recovery copies. Use public client APIs for destination workspaces and a new-chat context handoff. This deliberately does not promise exact native-session migration or enforceable distributed execution ownership. Confidence: medium until isolated integration tests run.

### The problem, framed

- What: keep a selected project working tree consistent on two hosts.
- Why: continue from a phone while the original Mac is off.
- Who: a trusted operator controls both machines.
- When: explicit sync and optional periodic catch-up while the controller is running.
- Where: trusted plugin server subprocess on the Mac and a bounded Node worker through existing SSH authentication.
- Which: Paseo 0.19.1 public plugin contributions and SDK.
- How: scan both roots, compare with last successful baseline, reject conflicts, preserve previous versions, apply validated changes, verify and save baseline.
- How much: one initial release, not an all-provider migration platform. Large files, secrets, symlinks and Git metadata are excluded or rejected rather than silently handled.

### What must be true

| Requirement | State | Evidence/check |
| --- | --- | --- |
| Plugins can use filesystem/process APIs on daemon machine | verified, strong | [Plugin reference](https://paseo.sh/docs/plugins/reference.md), server runtime |
| Public SDK can create destination workspace/agent | verified, strong | [SDK](https://paseo.sh/docs/sdk/reference.md), workspace and agent creation |
| Client can borrow another paired host's API | verified, strong | [Released exports](https://github.com/getpaseo/paseo/blob/v0.19.1/packages/plugin/src/client/index.ts) |
| General plugin-to-plugin routed RPC is public | not found in checked surface | Installed `node_modules/@getpaseo/client/dist/index.d.ts`, PaseoApi |
| Native chat sessions are portable by copying messages | unverified | [Provider resume implementation](https://github.com/getpaseo/paseo/blob/v0.19.1/packages/server/src/server/agent/provider-session-import.ts); needs provider-specific demonstration |

### Options

| Aspect | SSH checkpoint worker | Mutagen integration | Syncthing integration |
| --- | --- | --- | --- |
| How | Bounded three-way manifest with recovery copies | Established three-way continuous sync | Established distributed file synchronization |
| Fit | No separate service; explicit apply and inspectable protocol | Strong long-term development sync candidate | Good multi-host/offline candidate |
| Gives up | High transfer cost; no large-tree optimization; controller required | Additional binary/remote agent; license/build review | Separate service and API credential configuration |
| Cost/risk | Custom reconciliation correctness must be extensively tested | Lower sync-engine implementation cost, more deployment work | Higher integration/setup surface |
| Failure | Reject conflict, changed source, unsafe paths, limits | Must integrate conflict/deletion and Git policies | Must integrate conflict copies and folder configuration |
| Evidence | Proposed; Node built-ins plus SSH | [Architecture](https://mutagen.io/documentation/synchronization/), [license](https://github.com/mutagen-io/mutagen/blob/master/LICENSE) | [Sync behavior](https://docs.syncthing.net/users/syncing.html) |
| Initial-scope completeness | 8/10 after tests; not full requested product | 7/10 pending pinned binary and status investigation | 6/10 pending API/deployment investigation |

RECOMMENDATION: SSH checkpoint worker for a constrained initial release because it can make preview, conflict refusal and recovery explicit without installing another service. Revisit an established engine before lifting project-size limits. This is not a claim that a new engine is generally preferable.

### Flow

```text
Plugin UI -> local coordinator -> local root
                   |
              SSH boundary
                   |
          Node worker -> remote root
                   |
           verified shared baseline <-- new
```

### Confidence and gaps

No runtime evidence existed when selecting this direction. Acceptance tests must cover both directions, deletion, collisions, stale snapshots, exclusions, partial failures and unsafe paths. SSH across two real machines, provider authentication and exact original chat continuity cannot be asserted from local tests. Environment parity must be supplied through explicit project-specific commands; platform-specific dependencies and credentials are not copied.

### Sources

1. [Paseo plugin reference](https://paseo.sh/docs/plugins/reference.md), live unversioned, publication date absent; trusted server filesystem/process access and UI contributions.
2. [Paseo SDK reference](https://paseo.sh/docs/sdk/reference.md), live unversioned; destination workspace/agent creation and timeline reads.
3. [Paseo v0.19.1 SDK source](https://github.com/getpaseo/paseo/blob/v0.19.1/packages/client/src/index.ts); public API inspected locally through installed declarations.
4. [Paseo publishing](https://paseo.sh/docs/plugins/publishing.md); official submission issue starts registry review PR.
5. [Mutagen Git guidance](https://mutagen.io/documentation/synchronization/version-control-systems/); independent Git metadata and working-file sync are different responsibilities.
6. [Mutagen synchronization](https://mutagen.io/documentation/synchronization/); established three-way reconciliation alternative.
7. [Syncthing synchronization](https://docs.syncthing.net/users/syncing.html); alternative conflict and offline model.
8. [Node 24 test runner](https://nodejs.org/docs/latest-v24.x/api/test.html); built-in test execution.

## Method

Time budget: 20 minutes initial investigation plus bounded local implementation trials. Official docs, installed 0.19.1 declarations, released source, existing local plugin examples. Minimum five credible sources including a primary: met. Independent evidence type: sync-engine documentation outside Paseo. Two research threads examined sync engines and SDK portability. No private remote hosts inspected. Known local CLI is 0.19.1; local Paseo source checkout is older and not used as release authority.

## Independent check

Independent comparison review found no unsupported core plugin/API premise. Two must-verify items (remote command boundary and worker packaging) were applied to the implementation plan, not independently rechecked. The plan's blocking recovery and reconciliation specifications were also completed. Real SSH and provider-native migration remain unverified.
