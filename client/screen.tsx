import { useEffect, useRef, useState } from "react";
import { getPaseoClient, usePaseo, useRpc, type PluginScreenProps } from "@getpaseo/plugin/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listPairs, savePair, previewPair, syncPair, setAutomatic, recoverPair, verifyDestination } from "../shared/contracts.ts";
import { readHandoff } from "./handoff.ts";
import { SyncInterface } from "./interface.tsx";
import type { Preview } from "./view-state.ts";

export function Synchronise(props: PluginScreenProps) {
  return <Controller key={props.host.id} {...props} />;
}

function Controller(props: PluginScreenProps) {
  const list = useRpc(listPairs);
  const save = useRpc(savePair);
  const preview = useRpc(previewPair);
  const sync = useRpc(syncPair);
  const automatic = useRpc(setAutomatic);
  const recover = useRpc(recoverPair);
  const destination = useRpc(verifyDestination);
  const paseo = usePaseo();
  const cache = useQueryClient();
  const queryKey = ["synchronise", props.host.id, "pairs"];
  const pairs = useQuery({ queryKey, queryFn: () => list({}), refetchInterval: 5000, retry: false });
  const status = pairs.data?.[0];
  const projects = useQuery({ queryKey: ["synchronise", props.host.id, "projects"], queryFn: async () => {
    const result = await paseo.projects.list();
    return result.projects.map((entry) => ({ id: entry.projectId, name: entry.projectDisplayName, root: entry.projectRootPath }));
  }, enabled: pairs.isSuccess && !status, retry: false, refetchInterval: 10000 });
  const [pending, setPending] = useState("");
  const active = useRef(false);
  const alive = useRef(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [changes, setChanges] = useState<{ value: Preview; checkpoint: string } | null>(null);
  const checkpoint = `${status?.pair.id}:${status?.state}:${status?.lastSync}:${status?.error}`;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const action = async (label: string, work: () => Promise<string | void>, writes = false) => {
    if (active.current) return;
    active.current = true;
    setPending(label); setError(""); setNotice("");
    if (writes) setChanges(null);
    try {
      const message = await work();
      if (alive.current && message) setNotice(message);
    } catch (cause) {
      if (alive.current) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      await cache.invalidateQueries({ queryKey });
      active.current = false;
      if (alive.current) setPending("");
    }
  };
  const remote = (verified: string, needsCheckpoint: boolean) => {
    if (!status || status.state !== "ready") throw new Error("Project must be ready before continuing on the server");
    if (needsCheckpoint && !status.lastSync) throw new Error("Complete the first synchronization before opening the server workspace");
    if (!status.pair.destinationHostId || verified !== status.pair.destinationHostId) throw new Error("Verify the Paseo host is the SSH destination first");
    if (!props.navigation) throw new Error("Update the Paseo app to use destination navigation");
    return getPaseoClient(status.pair.destinationHostId);
  };
  return <SyncInterface key={status?.pair.id ?? "setup"} {...props} status={status} loading={pairs.isPending}
    projects={projects.data ?? []} projectsLoading={projects.isPending} projectsError={projects.error?.message ?? ""} onRefreshProjects={() => { void projects.refetch(); }}
    loadError={pairs.error ? String(pairs.error.message) : ""} error={error} notice={notice} pending={pending}
    preview={changes?.checkpoint === checkpoint ? changes.value : null} navigationAvailable={Boolean(props.navigation)}
    onRetry={() => { void pairs.refetch(); }}
    onSave={(form) => { void action("Creating project pair", async () => {
      const selected = projects.data?.find((entry) => entry.id === form.projectId);
      if (projects.isError || !selected || selected.root !== form.localRoot || selected.name !== form.name) throw new Error("Choose a current existing project. Refresh and select it again.");
      await save({ ...form, autoSync: false }); return "Project paired. Preview both directories before your first sync.";
    }, true); }}
    onPreview={() => { if (!status) return; void action("Reading changes", async () => { const value = await preview({ id: status.pair.id }); if (alive.current) setChanges({ value, checkpoint }); }); }}
    onSync={() => { if (!status || pairs.isError) return; void action("Synchronizing files", async () => { const result = await sync({ id: status.pair.id }); return `Checkpoint saved. ${result.toLocal.length} changes to this host, ${result.toRemote.length} to the server.`; }, true); }}
    onAutomatic={(enabled) => { if (!status || pairs.isError) return; void action("Updating catch-up", async () => { await automatic({ id: status.pair.id, enabled }); return enabled ? "Catch-up enabled. Keep both roots quiet while it runs." : "Catch-up disabled."; }); }}
    onRecover={() => { if (!status || pairs.isError) return; void action("Acknowledging recovery", async () => { await recover({ id: status.pair.id }); return "Acknowledged. Previous checkpoint retained. Preview before synchronizing again."; }, true); }}
    onOpen={(verified) => { if (!status || pairs.isError) return; void action("Opening server workspace", async () => {
      const api = remote(verified, true);
      await destination({ id: status.pair.id });
      if (!alive.current) return;
      const workspace = await api.workspaces.open(status.pair.remoteRoot);
      if (alive.current) props.navigation!.openWorkspace({ workspaceId: workspace.id, serverId: status.pair.destinationHostId, focusHost: props.navigation!.supportsFocusHost });
    }); }}
    onHandoff={(agentId, provider, verified) => { if (!status || pairs.isError) return; void action("Preparing new server chat", async () => {
      const api = remote(verified, false);
      if (!agentId || !provider.includes("/")) throw new Error("Enter the source agent and destination provider/model");
      const source = paseo.agents.ref(agentId);
      if (!await source.refresh()) throw new Error("Source agent does not exist");
      if (!alive.current) return;
      if (source.cwd !== status.pair.localRoot) throw new Error("Source agent must use the paired project directory");
      if (source.status === "running" || source.status === "initializing") throw new Error("Stop the source agent before handing off context");
      const transcript = await readHandoff(source);
      if (!alive.current) return;
      await sync({ id: status.pair.id });
      if (!alive.current) return;
      await destination({ id: status.pair.id });
      if (!alive.current) return;
      const workspace = await api.workspaces.open(status.pair.remoteRoot);
      if (!alive.current) return;
      const agent = await workspace.agents.create({ config: { provider }, title: `Handoff: ${status.pair.name}` });
      if (!alive.current) return;
      await agent.send(transcript);
      if (alive.current) props.navigation!.openAgent({ agentId: agent.id, serverId: status.pair.destinationHostId, focusHost: props.navigation!.supportsFocusHost });
    }, true); }} />;
}
