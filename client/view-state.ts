export type Setup = { projectId?: string; name: string; localRoot: string; sshTarget: string; remoteRoot: string; destinationHostId: string };
export const emptySetup: Setup = { name: "", localRoot: "", sshTarget: "", remoteRoot: "", destinationHostId: "" };
export type Preview = { toLocal: string[]; toRemote: string[]; conflicts: string[] };

export function setupErrors(form: Setup): Partial<Record<keyof Setup, string>> {
  const errors: Partial<Record<keyof Setup, string>> = {};
  if (!form.name.trim()) errors.name = "Give this project a name.";
  if (!form.localRoot.startsWith("/") || form.localRoot === "/") errors.localRoot = "Use the full project path, starting with /.";
  if (!/^(?:[A-Za-z0-9_][A-Za-z0-9_.-]*@)?[A-Za-z0-9][A-Za-z0-9.-]*$/.test(form.sshTarget)) errors.sshTarget = "Use user@hostname or an SSH config alias, without a port.";
  if (!form.remoteRoot.startsWith("/") || form.remoteRoot === "/") errors.remoteRoot = "Use the full existing server directory, starting with /.";
  return errors;
}

export function remoteDisabledReason(input: { state: string; lastSync: string | null; hostId: string; verified: boolean; navigationAvailable: boolean; needsCheckpoint?: boolean }): string | null {
  if (input.state !== "ready") return "Resolve the blocked operation before continuing on the server.";
  if (input.needsCheckpoint !== false && !input.lastSync) return "Complete your first sync before opening the server workspace.";
  if (!input.hostId) return "This pair has no Paseo host ID. File synchronization still works.";
  if (!input.navigationAvailable) return "Update the Paseo app to open server workspaces.";
  if (!input.verified) return "Verify that the Paseo host and SSH destination are the same machine.";
  return null;
}

export function statusLabel(state: string, lastSync: string | null): string {
  if (state === "blocked") return "Needs attention";
  if (state === "syncing") return "Synchronizing";
  return lastSync ? "Ready to sync" : "First sync pending";
}
