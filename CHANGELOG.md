# Changelog

## 0.1.0-beta.8

- Make the project picker search a full-width field without a duplicate label or section.
- Use single clickable project rows with name, path and a selected checkmark.
- Remove repeated Select buttons; autofocus search and support keyboard row activation.

## 0.1.0-beta.7

- Consolidate project search and selection in one host-owned modal picker.
- Show the chosen project and path together; remove routine search/refresh rows from setup.
- Keep retry/refresh only for empty/error recovery and give result actions project-specific names.

## 0.1.0-beta.6

- Replace custom branded interface and controls with Paseo public settings components.
- Use a 720-pixel settings column, host-owned row dividers, selectors, switches and outline actions.
- Remove duplicate title, slogan, beta badge and progress bars.
- Preserve registered-project-only selection, input keyboard safeguards and sync/recovery gates.

## 0.1.0-beta.5

- Choose local sources from existing registered Paseo projects only, with searchable names and paths.
- Recheck selected project identity, name and directory on the server before saving.
- Preserve existing pairs and destination setup.

## 0.1.0-beta.4

- Replace the long setup page with guided pairing and a focused project dashboard.
- Group previews by direction and conflicts; show status, checkpoints and named busy feedback.
- Add contextual recovery inspection and progressive disclosure for server continuation and details.
- Scope transient state to controller hosts, invalidate stale previews and suppress duplicate actions.
- Keep setup hidden until query state is established; pause writes when status refresh fails.
- Add actual-interface fixture rendering and controller verification without changing server sync rules.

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
