import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { getPaseoClient, usePaseo, useRpc, type PluginScreenProps } from "@getpaseo/plugin/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listPairs, savePair, previewPair, syncPair, setAutomatic, recoverPair, verifyDestination } from "../shared/contracts.ts";
import type { Pair } from "../shared/contracts.ts";
import { readHandoff } from "./handoff.ts";

export function Synchronise({ theme, layout, navigation }: PluginScreenProps) {
  const list = useRpc(listPairs);
  const save = useRpc(savePair);
  const preview = useRpc(previewPair);
  const sync = useRpc(syncPair);
  const automatic = useRpc(setAutomatic);
  const recover = useRpc(recoverPair);
  const destination = useRpc(verifyDestination);
  const paseo = usePaseo();
  const cache = useQueryClient();
  const pairs = useQuery({ queryKey: ["synchronise", "pairs"], queryFn: () => list({}), refetchInterval: 5000 });
  const [form, setForm] = useState({ name: "", localRoot: "", remoteRoot: "", sshTarget: "", destinationHostId: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [agentId, setAgentId] = useState("");
  const [provider, setProvider] = useState("");
  const [confirmedDestination, setConfirmedDestination] = useState("");
  const colors = theme.colors;
  const action = async (work: () => Promise<unknown>) => {
    setBusy(true); setError(""); setMessage("");
    try { await work(); await cache.invalidateQueries({ queryKey: ["synchronise", "pairs"] }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(false); }
  };
  const button = (label: string, work: () => Promise<unknown>, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: busy || disabled }} disabled={busy || disabled}
      onPress={() => void action(work)} style={{ paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: colors.foregroundMuted, opacity: busy || disabled ? 0.45 : 1 }}>
      <Text style={{ color: colors.foreground, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
  const openRemote = async (pair: Pair) => {
    if (!pair.destinationHostId) throw new Error("Set the destination Paseo host ID when creating the pair");
    if (confirmedDestination !== pair.destinationHostId) throw new Error("Verify the Paseo host identity below before opening its workspace");
    await destination({ id: pair.id });
    const remote = getPaseoClient(pair.destinationHostId);
    const workspace = await remote.workspaces.open(pair.remoteRoot);
    if (!navigation) throw new Error("Update the Paseo app to use destination navigation");
    navigation.openWorkspace({ workspaceId: workspace.id, serverId: pair.destinationHostId, focusHost: navigation.supportsFocusHost });
  };
  const handoff = async (pair: Pair) => {
    if (!navigation) throw new Error("Update the app to use destination navigation");
    if (!pair.destinationHostId || !agentId.trim() || !provider.includes("/")) throw new Error("Enter source agent ID, destination host ID, and destination provider/model");
    if (confirmedDestination !== pair.destinationHostId) throw new Error("Verify the Paseo host identity below before sending chat context");
    const source = paseo.agents.ref(agentId.trim());
    const refreshed = await source.refresh();
    if (!refreshed) throw new Error("Source agent does not exist");
    if (source.cwd !== pair.localRoot) throw new Error("Source agent directory must equal the paired local directory");
    if (source.status === "running" || source.status === "initializing") throw new Error("Stop the source agent before handing off context");
    const transcript = await readHandoff(source);
    await sync({ id: pair.id });
    await destination({ id: pair.id });
    const remote = getPaseoClient(pair.destinationHostId);
    const workspace = await remote.workspaces.open(pair.remoteRoot);
    const agent = await workspace.agents.create({ config: { provider: provider.trim() }, title: `Handoff: ${pair.name}` });
    await agent.send(transcript);
    navigation.openAgent({ agentId: agent.id, serverId: pair.destinationHostId, focusHost: navigation.supportsFocusHost });
  };
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface0 }} contentContainerStyle={{ padding: layout.compact ? 16 : 32, gap: 24 }}>
      <View style={{ gap: 8, maxWidth: 820 }}>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: 28, fontWeight: "700" }}>Synchronise</Text>
        <Text style={{ color: colors.foregroundMuted, fontSize: 15, lineHeight: 23 }}>Keep one selected project on two hosts. Preview changes, synchronize, then open the remote workspace. Initial beta: one pair per controller.</Text>
      </View>
      <View style={{ maxWidth: 820, gap: 8 }}>
        <Text style={{ color: colors.foreground, fontWeight: "600" }}>Before you sync</Text>
        <Text style={{ color: colors.foregroundMuted, lineHeight: 22 }}>Stop agents, terminals and editors writing to either root. Synchronise does not lock processes. Git internals, known credential filenames and generated dependencies are excluded. Chats and running processes are not migrated.</Text>
        <Text style={{ color: colors.foregroundMuted, lineHeight: 22 }}>Automatic catch-up runs every 60 seconds only while this controller is online. Keep it off while either host is actively changing files.</Text>
      </View>
      {error || pairs.error ? <Text accessibilityRole="alert" style={{ color: colors.foreground }}>{error || String(pairs.error)}</Text> : null}
      {message ? <Text accessibilityLiveRegion="polite" selectable style={{ color: colors.foreground }}>{message}</Text> : null}
      {busy ? <Text accessibilityLiveRegion="polite" style={{ color: colors.foregroundMuted }}>Working. Keep both hosts reachable.</Text> : null}
      <View style={{ gap: 20, maxWidth: 820 }}>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: 20, fontWeight: "600" }}>Project pairs</Text>
        {pairs.isLoading ? <Text style={{ color: colors.foregroundMuted }}>Loading project pairs…</Text> : null}
        {pairs.data?.length === 0 ? <Text style={{ color: colors.foregroundMuted }}>No projects paired yet. Add two existing directories below.</Text> : null}
        {pairs.data?.map((status) => <View key={status.pair.id} style={{ gap: 10, borderTopWidth: 1, borderColor: colors.foregroundMuted, paddingTop: 16 }}>
          <Text style={{ color: colors.foreground, fontSize: 17, fontWeight: "600" }}>{status.pair.name} · {status.state}</Text>
          <Text selectable style={{ color: colors.foregroundMuted }}>{status.pair.localRoot}{"\n"}↔ {status.pair.sshTarget}:{status.pair.remoteRoot}</Text>
          <Text style={{ color: colors.foregroundMuted }}>{status.lastSync ? `Last synchronized ${new Date(status.lastSync).toLocaleString()}` : "Not synchronized yet"}</Text>
          {status.error ? <Text selectable style={{ color: colors.foreground }}>{status.error}</Text> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {button("Preview", async () => { const result = await preview({ id: status.pair.id }); setMessage(`To this host (${result.toLocal.length}):\n${result.toLocal.join("\n")}\nTo remote (${result.toRemote.length}):\n${result.toRemote.join("\n")}\nConflicts (${result.conflicts.length}):\n${result.conflicts.join("\n")}`); })}
            {button("Synchronize now", async () => { const result = await sync({ id: status.pair.id }); setMessage(`Synchronized ${result.toLocal.length + result.toRemote.length} changes.`); }, status.state !== "ready")}
            {button(status.pair.autoSync ? "Disable catch-up" : "Enable catch-up", async () => { await automatic({ id: status.pair.id, enabled: !status.pair.autoSync }); }, status.state !== "ready")}
            {button("Open remote workspace", () => openRemote(status.pair), !status.lastSync || status.state !== "ready" || !status.pair.destinationHostId)}
            {button("Sync and start new chat with context", () => handoff(status.pair), status.state !== "ready" || !agentId || !provider || !status.pair.destinationHostId)}
            {status.state === "blocked" ? button("I inspected both roots and recovery copies", async () => { await recover({ id: status.pair.id }); setMessage("Previous baseline retained. Preview before synchronizing again."); }) : null}
          </View>
        </View>)}
      </View>
      <View style={{ gap: 12, maxWidth: 820 }}>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: 20, fontWeight: "600" }}>Pair a project</Text>
        <Text style={{ color: colors.foregroundMuted, lineHeight: 22 }}>Both directories must already exist. The remote host needs Node 24 and key-based SSH with a trusted host key. Use an SSH config alias for a custom port. This transfers project contents to that host.</Text>
        {([
          ["name", "Project name", "My project"], ["localRoot", "Directory on this host", "/Users/me/projects/app"],
          ["sshTarget", "SSH destination", "user@server"], ["remoteRoot", "Directory on remote host", "/home/me/projects/app"],
          ["destinationHostId", "Destination Paseo host ID (optional)", "srv_…"],
        ] as const).map(([key, label, placeholder]) => <View key={key} style={{ gap: 6 }}>
          <Text style={{ color: colors.foreground }}>{label}</Text>
          <TextInput accessibilityLabel={label} autoCapitalize="none" autoCorrect={false} value={form[key]} onChangeText={(value) => setForm((previous) => ({ ...previous, [key]: value }))}
            placeholder={placeholder} placeholderTextColor={colors.foregroundMuted} style={{ color: colors.foreground, borderWidth: 1, borderColor: colors.foregroundMuted, padding: 12, borderRadius: 8, minHeight: 44 }} />
        </View>)}
        <View style={{ alignSelf: "flex-start" }}>{button("Save project pair", async () => { await save({ ...form, autoSync: false }); setForm({ name: "", localRoot: "", remoteRoot: "", sshTarget: "", destinationHostId: "" }); setMessage("Pair saved. Preview before the first synchronization."); }, (pairs.data?.length ?? 0) > 0)}</View>
      </View>
      <View style={{ gap: 10, maxWidth: 820 }}>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: 20, fontWeight: "600" }}>Verify destination</Text>
        <Text style={{ color: colors.foregroundMuted, lineHeight: 22 }}>SSH and Paseo connections are independent. Verify in Paseo host settings that the destination host is the same machine as the SSH target and owns the remote directory. Type its host ID to confirm before opening a workspace or sending chat context.</Text>
        <TextInput accessibilityLabel="Verified destination host ID" placeholder="Verified destination host ID" placeholderTextColor={colors.foregroundMuted} autoCapitalize="none" value={confirmedDestination} onChangeText={setConfirmedDestination} style={{ color: colors.foreground, borderWidth: 1, borderColor: colors.foregroundMuted, padding: 12, borderRadius: 8 }} />
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: 20, fontWeight: "600" }}>Optional chat handoff</Text>
        <Text style={{ color: colors.foregroundMuted, lineHeight: 22 }}>Starts a new destination chat with visible user and assistant text. It does not preserve the original session, attachments, tools or credentials. The destination provider will receive the transcript and may respond. Configure its login and project dependencies separately first. Do not retry an uncertain creation without checking the destination.</Text>
        <TextInput accessibilityLabel="Source agent ID" placeholder="Source agent ID" placeholderTextColor={colors.foregroundMuted} autoCapitalize="none" value={agentId} onChangeText={setAgentId} style={{ color: colors.foreground, borderWidth: 1, borderColor: colors.foregroundMuted, padding: 12, borderRadius: 8 }} />
        <TextInput accessibilityLabel="Destination provider and model" placeholder="Destination provider/model" placeholderTextColor={colors.foregroundMuted} autoCapitalize="none" value={provider} onChangeText={setProvider} style={{ color: colors.foreground, borderWidth: 1, borderColor: colors.foregroundMuted, padding: 12, borderRadius: 8 }} />
      </View>
    </ScrollView>
  );
}
