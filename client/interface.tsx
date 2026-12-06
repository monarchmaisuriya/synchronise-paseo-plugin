import { useState } from "react";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import type { PluginScreenProps } from "@getpaseo/plugin/client";
import type { Pair } from "../shared/contracts.ts";
import { emptySetup, setupErrors, remoteDisabledReason, statusLabel } from "./view-state.ts";
import type { Setup, Preview } from "./view-state.ts";
import type { ExistingProject } from "../shared/projects.ts";

export type PairStatus = { pair: Pair; state: "ready" | "syncing" | "blocked"; lastSync: string | null; error: string | null };
export type InterfaceProps = Pick<PluginScreenProps, "theme" | "layout"> & {
  status?: PairStatus; loading: boolean; loadError: string; error: string; notice: string; pending: string;
  preview: Preview | null; navigationAvailable: boolean;
  projects: ExistingProject[]; projectsLoading: boolean; projectsError: string; onRefreshProjects(): void;
  onRetry(): void; onSave(form: Setup): void; onPreview(): void; onSync(): void; onAutomatic(enabled: boolean): void;
  onRecover(): void; onOpen(verified: string): void; onHandoff(agentId: string, provider: string, verified: string): void;
};

export function SyncInterface(props: InterfaceProps) {
  const { theme: { colors: c }, layout, status, pending } = props;
  const [form, setForm] = useState<Setup>(emptySetup);
  const [step, setStep] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [expanded, setExpanded] = useState<"handoff" | "details" | null>(null);
  const [verified, setVerified] = useState(false);
  const [inspected, setInspected] = useState(false);
  const [agentId, setAgentId] = useState("");
  const [provider, setProvider] = useState("");
  const [focused, setFocused] = useState("");
  const [hovered, setHovered] = useState("");
  const [search, setSearch] = useState("");
  const selectedProject = props.projects.find((project) => project.id === form.projectId && project.root === form.localRoot && project.name === form.name);
  const projectReady = Boolean(selectedProject) && !props.projectsLoading && !props.projectsError;
  const filteredProjects = props.projects.filter((project) => `${project.name} ${project.root}`.toLowerCase().includes(search.trim().toLowerCase()));
  const busy = Boolean(pending) || status?.state === "syncing" || Boolean(props.loadError);
  const errors = setupErrors(form);
  const text = (content: ReactNode, muted = false) => <Text style={{ color: muted ? c.foregroundMuted : c.foreground, fontSize: 14, lineHeight: 22 }}>{content}</Text>;
  const button = (label: string, onPress: () => void, primary = false, disabled = false, icon?: string) => <Pressable
    accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || (label === "Try again" ? Boolean(pending) : busy), busy: pending === label }}
    disabled={disabled || (label === "Try again" ? Boolean(pending) : busy)} onPress={onPress} onFocus={() => setFocused(label)} onBlur={() => setFocused("")} onHoverIn={() => setHovered(label)} onHoverOut={() => setHovered("")}
    style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
      borderWidth: 1, borderColor: focused === label ? c.accent : primary ? c.accent : c.border,
      backgroundColor: primary ? c.accent : hovered === label || pressed ? c.surface2 : c.surface1, opacity: disabled || (label === "Try again" ? Boolean(pending) : busy) ? 0.5 : pressed ? 0.8 : 1 })}>
    {icon ? <Icon name={icon} size={16} color={primary ? c.accentForeground : c.foreground} /> : null}
    <Text style={{ color: primary ? c.accentForeground : c.foreground, fontSize: 14, fontWeight: "600" }}>{label}</Text>
  </Pressable>;
  const heading = (title: string, description?: string) => <View style={{ gap: 4 }}><Text accessibilityRole="header" style={{ fontSize: 18, lineHeight: 26, fontWeight: "600", color: c.foreground }}>{title}</Text>{description ? text(description, true) : null}</View>;
  const field = (key: keyof Setup, label: string, placeholder: string, hint?: string) => <View style={{ gap: 6 }}>
    <Text style={{ color: c.foreground, fontSize: 14, fontWeight: "500" }}>{label}</Text>
    <TextInput accessibilityLabel={label} editable={!busy} autoCapitalize="none" autoCorrect={false} value={form[key]}
      onChangeText={(value) => setForm((old) => ({ ...old, [key]: value }))} placeholder={placeholder} placeholderTextColor={c.foregroundMuted}
      onFocus={() => setFocused(key)} onBlur={() => setFocused("")} style={{ minHeight: 46, borderWidth: 1, borderColor: attempted && errors[key] ? c.statusDanger : focused === key ? c.accent : c.border, borderRadius: 8, padding: 12, color: c.foreground, backgroundColor: c.surface0, fontSize: 14 }} />
    {attempted && errors[key] ? <Text accessibilityRole="alert" style={{ color: c.statusDanger, fontSize: 13 }}>{errors[key]}</Text> : hint ? text(hint, true) : null}
  </View>;
  const toggle = (label: string, checked: boolean, change: () => void, hint: string, disabled = false) => <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked, disabled: busy || disabled }} disabled={busy || disabled} onPress={change}
    style={{ minHeight: 48, flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 8 }}>
    <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 1, borderColor: checked ? c.accent : c.foregroundMuted, backgroundColor: checked ? c.accent : c.surface0, alignItems: "center", justifyContent: "center", marginTop: 2 }}>{checked ? <Icon name="Check" size={15} color={c.accentForeground} /> : null}</View>
    <View style={{ flex: 1, gap: 3 }}><Text style={{ color: c.foreground, fontWeight: "500", fontSize: 14 }}>{label}</Text>{text(hint, true)}</View>
  </Pressable>;
  const banner = (message: string, danger = false) => <View accessibilityRole={danger ? "alert" : undefined} accessibilityLiveRegion="polite" style={{ padding: 14, borderWidth: 1, borderColor: danger ? c.statusDanger : c.border, borderRadius: 8, backgroundColor: c.surface1, flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
    <Icon name={danger ? "CircleAlert" : "CircleCheck"} size={18} color={danger ? c.statusDanger : c.statusSuccess} /><Text selectable style={{ flex: 1, color: c.foreground, lineHeight: 21, fontSize: 14 }}>{message}</Text>
  </View>;
  const reason = status ? remoteDisabledReason({ state: status.state, lastSync: status.lastSync, hostId: status.pair.destinationHostId, verified, navigationAvailable: props.navigationAvailable }) : null;
  const handoffReason = status ? remoteDisabledReason({ state: status.state, lastSync: status.lastSync, hostId: status.pair.destinationHostId, verified, navigationAvailable: props.navigationAvailable, needsCheckpoint: false }) : null;
  const next = () => {
    if (step === 0 && !projectReady) { setAttempted(true); return; }
    const keys: (keyof Setup)[] = step === 0 ? ["name", "localRoot"] : ["sshTarget", "remoteRoot"];
    setAttempted(true);
    if (keys.some((key) => errors[key])) return;
    setAttempted(false); setStep(step + 1);
  };
  return <ScrollView style={{ flex: 1, backgroundColor: c.surface0 }} contentContainerStyle={{ padding: layout.compact ? 20 : 40, paddingBottom: 64, alignItems: "center" }}>
    <View style={{ width: "100%", maxWidth: 960, gap: 28 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: c.surface2, justifyContent: "center", alignItems: "center" }}><Icon name="RefreshCw" size={22} color={c.foreground} /></View>
        <View style={{ flex: 1, gap: 2 }}><Text accessibilityRole="header" style={{ color: c.foreground, fontWeight: "700", fontSize: 25, lineHeight: 32 }}>Synchronise</Text>{text("Your project. Two hosts. One checkpoint.", true)}</View>
        {!layout.compact ? <Text style={{ color: c.foregroundMuted, fontSize: 12, borderWidth: 1, borderColor: c.border, borderRadius: 5, paddingVertical: 4, paddingHorizontal: 8 }}>BETA · ONE PAIR</Text> : null}
      </View>
      {props.loading && !status ? <View style={{ paddingVertical: 64, alignItems: "center", gap: 12 }}><ActivityIndicator color={c.accent} />{text("Loading your project…", true)}</View> : props.loadError && !status ? <View style={{ gap: 14 }}>{banner(`Could not load your project. ${props.loadError}`, true)}<View style={{ alignSelf: "flex-start" }}>{button("Try again", props.onRetry)}</View></View> : <>
        {props.loadError && status ? <View style={{ gap: 10 }}>{banner(`Project status could not refresh. Actions are paused. ${props.loadError}`, true)}<View style={{ alignSelf: "flex-start" }}>{button("Try again", props.onRetry)}</View></View> : null}
        {props.error ? banner(props.error, true) : props.notice ? banner(props.notice) : null}
        {pending ? <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 10, alignItems: "center" }}><ActivityIndicator size="small" color={c.accent} />{text(`${pending}… Keep both hosts reachable.`, true)}</View> : null}
        {!status ? <View style={{ maxWidth: 640, width: "100%", alignSelf: "center", gap: 24 }}>
          {heading("Keep a project within reach", "Choose an existing Paseo project on this host, then pair it with a directory on your server.")}
          <View accessibilityLabel={`Setup step ${step + 1} of 3`} style={{ flexDirection: "row", gap: 6 }}>
            {["Project", "Server", "Review"].map((label, index) => <View key={label} style={{ flex: 1, gap: 8 }}><View style={{ height: 3, borderRadius: 2, backgroundColor: index <= step ? c.accent : c.border }} /><Text style={{ color: index === step ? c.foreground : c.foregroundMuted, fontWeight: index === step ? "600" : "400", fontSize: 13 }}>{label}</Text></View>)}
          </View>
          <View style={{ gap: 18 }}>
            {step === 0 ? <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Text style={{ flex: 1, color: c.foreground, fontWeight: "600", fontSize: 15 }}>Choose an existing project</Text>{button("Refresh projects", props.onRefreshProjects, false, props.projectsLoading, "RefreshCw")}</View>
              <TextInput accessibilityLabel="Search existing projects" placeholder="Search projects by name or path" placeholderTextColor={c.foregroundMuted} value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} style={{ minHeight: 46, padding: 12, borderWidth: 1, borderColor: c.border, borderRadius: 8, color: c.foreground, backgroundColor: c.surface0 }} />
              {props.projectsLoading ? <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><ActivityIndicator size="small" color={c.accent} />{text("Loading existing Paseo projects…", true)}</View> : props.projectsError ? banner(`Could not load projects. ${props.projectsError}`, true) : props.projects.length === 0 ? text("No projects registered on this host. Add a project in Paseo, then refresh this list. Manual paths are not supported.", true) : filteredProjects.length === 0 ? text("No projects match your search.", true) : <ScrollView style={{ maxHeight: 340, borderWidth: 1, borderColor: c.border, borderRadius: 10 }}>
                <View accessibilityRole="radiogroup" accessibilityLabel="Existing Paseo projects">{filteredProjects.map((project) => <Pressable key={project.id} accessibilityRole="radio" accessibilityLabel={`${project.name}, ${project.root}`} accessibilityState={{ checked: selectedProject?.id === project.id, disabled: busy }} disabled={busy} onPress={() => setForm((previous) => ({ ...previous, projectId: project.id, name: project.name, localRoot: project.root }))}
                  style={{ padding: 14, minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: selectedProject?.id === project.id ? c.surface2 : c.surface1, borderBottomWidth: 1, borderColor: c.border }}>
                  <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: selectedProject?.id === project.id ? c.accent : c.foregroundMuted, justifyContent: "center", alignItems: "center" }}>{selectedProject?.id === project.id ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent }} /> : null}</View>
                  <View style={{ flex: 1, gap: 4 }}><Text style={{ color: c.foreground, fontWeight: "500", fontSize: 14 }}>{project.name}</Text><Text selectable style={{ color: c.foregroundMuted, fontSize: 13, lineHeight: 20 }}>{project.root}</Text></View>
                </Pressable>)}</View>
              </ScrollView>}
              {attempted && !projectReady ? <Text accessibilityRole="alert" style={{ color: c.statusDanger }}>Select a project from the current list to continue.</Text> : null}
              {text("The registered name and directory are used as-is. Selecting does not create a project or copy files. Synchronization limits still apply.", true)}
            </> : step === 1 ? <>{field("sshTarget", "SSH destination", "developer@devbox", "Existing key-based SSH access is required. Use a config alias for custom ports.")}{field("remoteRoot", "Project directory on the server", "/home/developer/projects/storefront", "Create this directory first. The server needs Node 24 or later.")}{field("destinationHostId", "Paseo host ID (optional)", "srv_…", "Enables opening the server workspace. Find it in the destination host’s settings.")}</> : <>
              <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: 10, padding: 18, gap: 12, backgroundColor: c.surface1 }}>{heading(form.name)}{text("This host", true)}<Text selectable style={{ color: c.foreground, fontSize: 14, lineHeight: 22 }}>{form.localRoot}</Text><Icon name="ArrowDownUp" size={18} color={c.foregroundMuted} />{text(form.sshTarget, true)}<Text selectable style={{ color: c.foreground, fontSize: 14, lineHeight: 22 }}>{form.remoteRoot}</Text></View>
              {text("Saving only creates the pair. It does not copy files or start automatic sync.", true)}
              {text("Before your first sync: stop writers on both hosts and keep an independent backup. Git internals, known credential filenames and generated dependencies are excluded. Setup and original chats are not migrated.", true)}
            </>}
          </View>
          {step > 0 && !projectReady ? text("The selected project is no longer available or could not refresh. Go Back and select it again.", true) : null}
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}><View>{step > 0 ? button("Back", () => { setAttempted(false); setStep(step - 1); }) : null}</View>{step < 2 ? button("Continue", next, true, !projectReady, "ArrowRight") : button("Create project pair", () => { setAttempted(true); if (projectReady && !Object.keys(errors).length) props.onSave(form); }, true, !projectReady, "Link")}</View>
          <View style={{ borderTopWidth: 1, borderColor: c.border, paddingTop: 18 }}>{text("Local-first by design. The server retains its copy; this host catches up when it reconnects. One project pair is supported in this beta.", true)}</View>
        </View> : <>
          <View style={{ gap: 20 }}>
            <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 }}><Text accessibilityRole="header" style={{ color: c.foreground, fontSize: 22, fontWeight: "600", flexGrow: 1 }}>{status.pair.name}</Text><View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: status.state === "blocked" ? c.statusWarning : status.lastSync ? c.statusSuccess : c.foregroundMuted }} /><Text style={{ color: c.foreground, fontSize: 13 }}>{statusLabel(status.state, status.lastSync)}</Text></View></View>
            <View style={{ backgroundColor: c.surface1, borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: layout.compact ? 18 : 24, flexDirection: layout.compact ? "column" : "row", gap: 20, alignItems: layout.compact ? "stretch" : "center" }}>
              <View style={{ flex: 1, gap: 8 }}><View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Icon name="Laptop" size={17} color={c.foregroundMuted} /><Text style={{ color: c.foreground, fontWeight: "600", fontSize: 14 }}>This host</Text></View><Text selectable style={{ color: c.foregroundMuted, fontSize: 13, lineHeight: 21 }}>{status.pair.localRoot}</Text></View>
              <Icon name={layout.compact ? "ArrowDownUp" : "ArrowLeftRight"} size={20} color={c.foregroundMuted} />
              <View style={{ flex: 1, gap: 8 }}><View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Icon name="Server" size={17} color={c.foregroundMuted} /><Text style={{ color: c.foreground, fontWeight: "600", fontSize: 14 }}>{status.pair.sshTarget}</Text></View><Text selectable style={{ color: c.foregroundMuted, fontSize: 13, lineHeight: 21 }}>{status.pair.remoteRoot}</Text></View>
            </View>
            <View style={{ gap: 12 }}><View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>{button("Preview changes", props.onPreview, true, busy, "ScanLine")}{button("Synchronize now", props.onSync, false, status.state !== "ready", "RefreshCw")}</View>{text(status.lastSync ? `Last checkpoint: ${new Date(status.lastSync).toLocaleString()}` : "No checkpoint yet. Preview both directories before the first sync.", true)}{text("Stop agents, terminals and editors writing on either host before synchronizing. Synchronise does not lock them.", true)}</View>
          </View>
          {status.state === "blocked" ? <View style={{ gap: 14, padding: 20, borderWidth: 1, borderColor: c.statusWarning, borderRadius: 10, backgroundColor: c.surface1 }}>
            {heading("Review before continuing", "Automatic catch-up is off. Your previous checkpoint is retained.")}
            {status.error ? <Text selectable style={{ color: c.foreground, lineHeight: 22 }}>{status.error}</Text> : null}
            {text("Compare both roots and inspect .synchronise/recovery on each host. Preserve both versions of conflicts and resolve them manually. Acknowledging does not restore files or choose a winning version.", true)}
            {toggle("I inspected both roots and recovery copies", inspected, () => setInspected(!inspected), "After acknowledging, preview again before synchronizing.")}
            <View style={{ alignSelf: "flex-start" }}>{button("Acknowledge inspection", () => { setInspected(false); props.onRecover(); }, false, !inspected)}</View>
          </View> : null}
          {props.preview ? <View style={{ gap: 14 }}>
            {heading("Change preview", "Advisory snapshot. Synchronizing scans again; files may have changed since this preview.")}
            <View style={{ flexDirection: layout.compact ? "column" : "row", gap: 20 }}>
              {([{ title: "To this host", paths: props.preview.toLocal, icon: "Download" }, { title: "To server", paths: props.preview.toRemote, icon: "Upload" }, { title: "Conflicts", paths: props.preview.conflicts, icon: "TriangleAlert" }] as const).map((group) => <View key={group.title} style={{ flex: 1, borderTopWidth: 1, borderColor: c.border, paddingTop: 14, gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name={group.icon} size={16} color={group.title === "Conflicts" && group.paths.length ? c.statusWarning : c.foregroundMuted} /><Text style={{ color: c.foreground, fontSize: 14, fontWeight: "600", flex: 1 }}>{group.title}</Text><Text style={{ color: c.foregroundMuted, fontSize: 13 }}>{group.paths.length}</Text></View>
                {group.paths.length ? <ScrollView style={{ maxHeight: 240 }}><View style={{ gap: 8 }}>{group.paths.map((path) => <Text key={path} selectable style={{ color: c.foregroundMuted, fontSize: 13, lineHeight: 20 }}>{path}</Text>)}</View></ScrollView> : text("No changes", true)}
              </View>)}
            </View>
            {props.preview.conflicts.length ? text("Conflicts block synchronization. Resolve them on both hosts, then preview again.", true) : null}
          </View> : null}
          <View style={{ borderTopWidth: 1, borderColor: c.border, paddingTop: 18, gap: 6 }}>
            {toggle("Automatic catch-up", status.pair.autoSync, () => props.onAutomatic(!status.pair.autoSync), "Checks every 60 seconds while this controller is online. Keep off while either host is actively changing files.", status.state !== "ready")}
          </View>
          {(["handoff", "details"] as const).map((section) => <View key={section} style={{ borderTopWidth: 1, borderColor: c.border, paddingTop: 12, gap: 14 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === section }} onPress={() => setExpanded(expanded === section ? null : section)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 }}><Icon name={section === "handoff" ? "Send" : "Info"} size={17} color={c.foregroundMuted} /><Text style={{ color: c.foreground, fontSize: 15, fontWeight: "500", flex: 1 }}>{section === "handoff" ? "Continue on the server" : "Connection details and limits"}</Text><Icon name={expanded === section ? "ChevronUp" : "ChevronDown"} size={16} color={c.foregroundMuted} /></Pressable>
            {expanded === section && section === "details" ? <View style={{ gap: 10 }}>{text(`Paseo host: ${status.pair.destinationHostId || "Not configured"}`, true)}{text("One pair per controller. Up to 5,000 files, 8 MiB per file and 32 MiB per snapshot. Symlinks and special files are rejected. Known credential filenames, Git internals and generated dependencies are excluded; arbitrary secret content is not detected.", true)}{text("The server retains its copy. This controller must reconnect for changes to return. Dependencies, credentials, processes and identical operating-system setup are not copied.", true)}</View> : null}
            {expanded === section && section === "handoff" ? <View style={{ gap: 16 }}>
              {text("SSH and Paseo are separate connections. Verify in host settings that this Paseo host is the same machine as the SSH target and owns the server directory.", true)}
              {status.pair.destinationHostId ? toggle(`I verified ${status.pair.destinationHostId}`, verified, () => setVerified(!verified), "Confirmation applies only while this screen is open. The server’s endpoint marker is also checked before opening.") : null}
              {reason ? text(reason, true) : null}<View style={{ alignSelf: "flex-start" }}>{button("Open server workspace", () => props.onOpen(verified ? status.pair.destinationHostId : ""), false, Boolean(reason), "ExternalLink")}</View>
              {heading("Start a new chat with context", "Optional. Visible user and assistant text is sent to a new destination agent and its provider. The original session, tools, attachments and credentials are not migrated.")}
              <View style={{ gap: 6 }}><Text style={{ color: c.foreground, fontSize: 14 }}>Source agent ID</Text><TextInput accessibilityLabel="Source agent ID" autoCapitalize="none" autoCorrect={false} value={agentId} onChangeText={setAgentId} placeholder="Agent from the paired project" placeholderTextColor={c.foregroundMuted} style={{ color: c.foreground, backgroundColor: c.surface1, borderWidth: 1, borderColor: c.border, borderRadius: 8, padding: 12, minHeight: 46 }} /></View>
              <View style={{ gap: 6 }}><Text style={{ color: c.foreground, fontSize: 14 }}>Destination provider/model</Text><TextInput accessibilityLabel="Destination provider and model" autoCapitalize="none" autoCorrect={false} value={provider} onChangeText={setProvider} placeholder="provider/model" placeholderTextColor={c.foregroundMuted} style={{ color: c.foreground, backgroundColor: c.surface1, borderWidth: 1, borderColor: c.border, borderRadius: 8, padding: 12, minHeight: 46 }} /></View>
              {text("Configure the provider login and project dependencies on the server first. If creation fails, inspect the destination before retrying to avoid duplicate chats.", true)}
              {handoffReason && handoffReason !== reason ? text(handoffReason, true) : null}
              <View style={{ alignSelf: "flex-start" }}>{button("Sync and start new chat", () => props.onHandoff(agentId.trim(), provider.trim(), verified ? status.pair.destinationHostId : ""), false, Boolean(handoffReason) || !agentId.trim() || !provider.includes("/"), "Send")}</View>
            </View> : null}
          </View>)}
        </>}
      </>}
    </View>
  </ScrollView>;
}
