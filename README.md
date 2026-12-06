# Synchronise

A local-first Paseo plugin for checkpointed, bidirectional project-file synchronization over SSH.

**Status: initial beta.** This is a constrained working-tree synchronizer, not complete host migration. It does not yet satisfy automatic whole-project setup replication or exact resumable-chat migration. Do not use the first release on irreplaceable files without an independent backup.

The beta supports **one project pair per controller**. Run only one controller for that pair. Multi-project/multi-host synchronization is not implemented yet.

## Workflow

1. Prepare an existing destination directory and its dependencies on an always-on server.
2. Install Synchronise on the Mac/controller and configure both roots and an SSH destination.
3. Stop writers on both hosts. Preview, then synchronize.
4. Open the remote workspace or explicitly start a new chat with transferred text context.
5. Pair your phone directly with the remote Paseo daemon. The Mac can now be off while remote work continues.
6. On returning, stop remote writers and synchronize back. The last successful checkpoint distinguishes one-sided edits from conflicts.

The remote copy remains on the server. Only selected project trees are transferred; all your other projects stay where they are. The Mac must be online for this controller to reconcile changes. No automatic task movement or distributed process lock is claimed.

## Requirements

- Paseo app and daemon 0.19.1 or later.
- Node 24 or later available as `node` on the remote SSH session's PATH.
- Existing noninteractive key-based OpenSSH access and a trusted host key.
- macOS or Linux project directories, canonical absolute paths without symlink ancestors.
- Both roots already exist. Source and destination tools, provider login, environment variables and services are configured separately.

SSH target syntax is a hostname or `user@hostname`. Use your SSH configuration for ports, identities and jump hosts. Host verification is never disabled. Pairing a Paseo host is separate from SSH access.

## Install

```bash
paseo plugin install git:monarchmaisuriya/synchronise-paseo-plugin --ref v0.1.0-beta.8
```

Plugins are trusted, unsandboxed code. Server code can access the daemon machine's files, processes, credentials and network. Enable plugins only after reviewing the source and this data-access policy. The plugin does not enable itself or change daemon configuration.

Open **Synchronise** in the sidebar or Command Center. Setup uses Paseo’s native settings sections, rows, inputs, selectors, switches and actions. The app owns the screen title; no separate branded hero is rendered. Choose project opens a minimal picker with one full-width search bar and whole-row project results. Click a row to select it; no separate Select buttons. Search and select an existing Paseo project on the selected host; selection closes the picker and shows the name and path together. Refresh is shown only for empty or failed lists, not in the normal flow. Its registered name and directory are read-only. No arbitrary local paths or new project names are accepted. Add missing projects in Paseo, then refresh. Saving rechecks the host registry and rejects removed or changed selections. Existing pairs are unchanged. Supply the SSH target, remote directory and optional destination Paseo server ID. Saving does not synchronize files. The paired dashboard replaces setup and shows both endpoints, checkpoint status and separate preview lists for changes toward each host and conflicts. Preview does not change project contents. Synchronize performs a new scan and may stop if files have changed since preview.

Recovery appears only when the pair is blocked and requires an explicit inspection acknowledgment. Expand **Continue on the server** for destination verification and new-chat handoff; **Connection details and limits** holds reference information. Leaving the screen does not cancel an in-flight request, but prevents the next client-coordinated handoff step from starting.

![Dashboard with synthetic example project](assets/screenshot-dashboard.png)

Screenshot: actual plugin interface rendered through the development web harness with synthetic project data and approximations of host-owned settings components. It is not an installed-app or real-server capture.

For phone access after the Mac turns off, connect the phone to the destination daemon before leaving. Opening a remote workspace through the Mac does not keep the Mac available.

## Safety contract

- First synchronization combines files present on only one side; differing same-path files conflict.
- Later one-sided edits and deletions propagate. Deletion against a changed peer conflicts.
- Any conflict stops the entire planned operation before application.
- Both roots are validated before either apply, and each target is checked again before replacement. External writers can still race after the final check. **Stop all writers first.**
- Existing overwritten/deleted bytes are retained at `.synchronise/recovery/<operation-id>/<relative-path>` on the modified host. New files have no previous copy.
- Recovery is per-file, not an atomic whole-project transaction. A crash can leave a partially applied batch.
- An interrupted or uncertain operation blocks the pair and disables catch-up. No timer retries its writes.
- After inspection and manual conflict resolution, acknowledge recovery in the UI. This retains the previous baseline; preview and reconcile again. Never acknowledge without checking both roots and recovery copies.
- Recovery copies are not automatically removed. Monitor disk use and retain an independent backup. Host loss may also lose its recovery copies.
- Do not run overlapping pairs from different controllers. Alias destinations can refer to the same server; one controller cannot detect that equivalence.
- First synchronization creates a private `.synchronise-endpoint` UUID marker in the remote root and pins it in pair state. Later writes require the same marker. A missing/replaced marker stops sync. It is not an OS-level lock or proof of physical host identity; do not copy markers or configure the same tree through another controller.

Pair state is stored in `~/.synchronise-paseo/pairs.json` with owner-only file permissions. It records roots, stamps, status and pending operation changes, which may include file contents. Keep the directory private. Do not delete state to bypass blocked recovery: losing a baseline changes deletion/conflict semantics.

## Exclusion policy

Exclusions apply by path segment, case-insensitively. Excluded content is neither transferred nor deleted. `.git` is excluded whether a file or directory; the destination is a working-tree mirror, not a clone of local Git internals. Create and maintain destination Git repositories separately. Commits and branch changes are not synchronized.

Directories/names: `.git`, `node_modules`, `.ssh`, `.aws`, `.azure`, `.gcloud`, `.gnupg`, `.paseo`, `.synchronise`, `dist`, `build`, `.next`, `.nuxt`, `.output`, `.cache`, `coverage`, `.turbo`, `.venv`, `venv`, `__pycache__`.

Credential/config names: `.env`, `.env.*`, `.envrc`, `.npmrc`, `.netrc`, `.pypirc`, `.git-credentials`, `.docker`, `.kube`, `.config`, SSH private/public identity names, `authorized_keys`, `credentials` and suffixed forms, `secret`/`secrets` and suffixed forms. Extensions `.pem`, `.key`, `.p12`, `.pfx`, `.keystore` are excluded. Temporary sync files and `.synchronise-endpoint` are excluded.

This does not detect credentials inside arbitrary source files. Inspect projects before transfer. Symlinks and special files cause rejection, even with an otherwise excluded filename. Empty directories are not represented. Executable/non-executable state is preserved; ownership and other permissions are not.

## Limits and setup portability

Maximum 5,000 files, 10,000 total visited entries, 64 path components, 8 MiB per file, 32 MiB total raw snapshot content, 48 MiB protocol message and 120 seconds per worker operation. Both sides hold snapshots in memory. Every sync scans whole trees. Large projects need a later streaming/established-engine integration rather than raising these limits blindly.

Dependencies such as `node_modules` cannot be copied as a portable environment. Install from reviewed lockfiles on the destination. Mac-only tools cannot be reproduced on Linux merely by copying files. Scripts are not run automatically. Automatic environment recipes remain unimplemented.

## Chat handoff

Enter the source agent ID and destination `provider/model`, then choose **Sync and start new chat with context** on a pair. The source directory must match the pair. Running/initializing agents are rejected. The destination provider must already be authenticated.

SSH and Paseo host configuration are independent. Verify the destination Paseo host is the same machine as the SSH target and owns the remote directory, then type its host ID in the verification field. This is explicit operator verification, not automatic cryptographic binding of the two connections. It resets when the screen remounts.

The plugin reads canonical paginated history, selects visible user/assistant text, synchronizes files, opens a destination workspace and starts a **new** agent. The provider receives the transcript and may respond. It is not a native session resume. Tools, attachments, hidden reasoning, credentials and original agent settings are omitted. History beyond 120,000 text characters or 50 pages is rejected rather than truncated. If a request fails after agent creation, inspect the destination before trying again to avoid duplicates.

## Develop and verify

```bash
npm ci --ignore-scripts
npm run check
```

`npm run build` bundles the Node worker into `server/worker-source.ts`. Commit that generated source. Installed users require no npm preparation step or runtime package download. Development dependencies are not installed with the Git plugin. Paseo supplies its own UI/SDK libraries.

Tests use synthetic temporary directories, a standalone subprocess worker and an injected local transport. They do not prove actual SSH connectivity, phone behavior, provider authentication, native-session migration or platform environment parity. Release notes state the exact evidence.

See [implementation plan](docs/2026-12-06-0025_synchronise_plan.md) and [research](docs/2026-12-06-0025_synchronise_research.md).
