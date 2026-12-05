# Changelog

## 0.1.0-beta.3

- Derive handoff types from the host-provided plugin client API so clean Git installs do not need development dependencies.

## 0.1.0-beta.2

- Package the project-root Synchronise icon for local installs and registry display.
- No synchronization behavior changes.

## 0.1.0-beta.1

- Add bounded checkpointed two-way file synchronization through SSH.
- Add conflict refusal, precondition validation and per-file recovery copies.
- Add project-pair configuration, previews, optional 60-second catch-up and blocked-operation recovery.
- Add destination workspace navigation and optional visible-text handoff into a new chat.
- Add isolated file, worker, recovery and handoff tests.

Known limits: no automatic environment replication, Git history synchronization, native session migration, process fencing or live process migration. Real SSH host, mobile UI and provider handoff remain unverified. See README for exact limits and data access.
