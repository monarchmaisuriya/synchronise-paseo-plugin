# Synchronise

Synchronise keeps one bounded project working tree on two trusted hosts. Preview changes, synchronize in either direction, and open the destination workspace from Paseo. Optional chat handoff starts a new conversation with visible user and assistant text. This beta supports one project pair per controller, not a multi-project synchronization service.

## How it works

The controller compares both directories with the last successful checkpoint. Changes on one side copy to the other. Conflicting edits stop the pair without choosing a winner. Overwritten or deleted files are retained in recovery folders. Optional catch-up checks every 60 seconds while the controller is running.

Paseo-native settings sections select an existing registered project, then show host connection and review. Project names and local paths cannot be entered manually; saving rechecks the selected host registry. Existing pairs are unchanged. The dashboard shows endpoints, checkpoint status and changes grouped by direction and conflicts. Recovery, server continuation and connection details appear only when needed. Screenshots show the actual shared interface in a development web harness with synthetic project data, not a connected production project.

## Setup

Requires Paseo 0.19.1 or later, Node 24 or later on both machines, existing key-based SSH access, a trusted SSH host key, and two existing canonical project directories. Configure an SSH alias for custom ports. Provider authentication, Git checkout setup, dependencies and services must be prepared separately on the destination. No software is downloaded or installed at runtime.

Install the plugin on the machine that coordinates synchronization. Pair the destination Paseo daemon with your phone separately so the phone can reach it when the controller is off. The destination daemon does not need the plugin for file transfer.

## Data and permissions

Backend plugin code reads and writes the configured project directories, launches SSH and Node, and stores pair state under the controller user's home directory. First sync creates a private identity marker in the remote project. A dependency-free worker runs in memory on the configured SSH target. Project bytes travel through SSH. No telemetry or third-party synchronization service is used.

Chat handoff sends selected visible conversation text to a new agent on the destination. The destination agent provider receives that text. Attachments, tools, hidden reasoning, credentials and native session state are not transferred. Verify that the independently configured Paseo destination is the same machine as the SSH target before opening a workspace or sending a transcript.

## Limits

This is an initial beta verified with local synthetic projects and the packaged worker. Real remote-server and phone operation require deployment testing. Stop writers on both roots before synchronization. The plugin does not lock agents, terminals or editors. Keep automatic catch-up disabled while files are actively changing.

Limits are 5,000 files, 8 MiB per file and 32 MiB of file contents per snapshot. It rejects symlinks, special files, case collisions and unsafe paths. Git internals, known credential filenames and common generated/dependency directories are excluded. This is filename filtering, not arbitrary secret detection. Review the documented policy before transferring any project.

Original resumable chats, processes, Git history, credentials and identical cross-platform environments are not migrated. Empty directories and non-executable permission details are not preserved. The controller must reconnect to both roots for changes to synchronize back. Recovery copies remain until manually reviewed and removed.
