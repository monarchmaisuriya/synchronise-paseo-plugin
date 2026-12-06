import { Children, Fragment, cloneElement, isValidElement, useState } from "react";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { Icon, Loading, Modal, ScrollView, TextInput, SettingsSection, SettingsCard as HostSettingsCard, SettingsRow, SettingsSwitch, SettingsAction } from "@getpaseo/plugin/client/ui";
import type { PluginScreenProps } from "@getpaseo/plugin/client";
import type { Pair } from "../shared/contracts.ts";
import { emptySetup, setupErrors, remoteDisabledReason, statusLabel } from "./view-state.ts";
import type { Setup, Preview } from "./view-state.ts";
import type { ExistingProject } from "../shared/projects.ts";
import { ProjectResult } from "./project-result.tsx";

function cardRows(children: ReactNode, prefix = "row"): ReactNode[] {
  return Children.toArray(children).flatMap((child, index) => {
    const key = `${prefix}:${isValidElement(child) ? child.key ?? index : index}`;
    if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) return cardRows(child.props.children, key);
    return [isValidElement(child) ? cloneElement(child, { key }) : child];
  });
}
function SettingsCard({ children }: { children: ReactNode }) {
  return <HostSettingsCard>{cardRows(children)}</HostSettingsCard>;
}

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
  const [showHandoff, setShowHandoff] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [verified, setVerified] = useState(false);
  const [inspected, setInspected] = useState(false);
  const [agentId, setAgentId] = useState("");
  const [provider, setProvider] = useState("");
  const [search, setSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const selectedProject = props.projects.find((project) => project.id === form.projectId && project.root === form.localRoot && project.name === form.name);
  const projectReady = Boolean(selectedProject) && !props.projectsLoading && !props.projectsError;
  const filteredProjects = props.projects.filter((project) => `${project.name} ${project.root}`.toLowerCase().includes(search.trim().toLowerCase()));
  const busy = Boolean(pending) || status?.state === "syncing" || Boolean(props.loadError);
  const errors = setupErrors(form);
  const reason = status ? remoteDisabledReason({ state: status.state, lastSync: status.lastSync, hostId: status.pair.destinationHostId, verified, navigationAvailable: props.navigationAvailable }) : null;
  const handoffReason = status ? remoteDisabledReason({ state: status.state, lastSync: status.lastSync, hostId: status.pair.destinationHostId, verified, navigationAvailable: props.navigationAvailable, needsCheckpoint: false }) : null;
  // SettingsInput does not expose native keyboard flags; the public input preserves technical text.
  const technicalInput = (label: string, value: string, change: (value: string) => void, placeholder: string, hint?: string, error?: string | null) => <SettingsRow key={label} label={label} hint={hint} error={error}>
    <TextInput accessibilityLabel={label} value={value} onChangeText={change} placeholder={placeholder} autoCapitalize="none" autoCorrect={false} editable={!busy} placeholderTextColor={c.foregroundMuted}
      style={{ minWidth: 180, maxWidth: "100%", minHeight: layout.compact ? 44 : 32, borderWidth: 1, borderColor: c.border, borderRadius: 6, paddingHorizontal: 12, color: c.foreground, backgroundColor: c.surface0, fontSize: 14 }} />
  </SettingsRow>;
  const field = (key: keyof Setup, label: string, placeholder: string, hint: string) => technicalInput(label, form[key] ?? "", (value) => setForm((previous) => ({ ...previous, [key]: value })), placeholder, hint, attempted ? errors[key] : null);
  const next = () => {
    setAttempted(true);
    if (!projectReady || (step === 1 && (errors.sshTarget || errors.remoteRoot))) return;
    setAttempted(false); setStep(step + 1);
  };
  const paths = (label: string, entries: string[]) => <SettingsRow label={`${label} (${entries.length})`} hint={entries.length ? undefined : "No changes"}>
    {entries.length ? <ScrollView style={{ maxHeight: 192, maxWidth: "100%" }}><View style={{ gap: 8 }}>{entries.map((path) => <Text key={path} selectable style={{ color: c.foregroundMuted, fontSize: 13, lineHeight: 20 }}>{path}</Text>)}</View></ScrollView> : null}
  </SettingsRow>;

  return <><ScrollView style={{ flex: 1, backgroundColor: c.surface0 }} contentContainerStyle={{ padding: layout.compact ? 16 : 24, paddingBottom: 48, alignItems: "center" }}>
    <View style={{ width: "100%", maxWidth: 720 }}>
      {props.loading && !status ? <Loading /> : props.loadError && !status ? <SettingsSection title="Connection"><SettingsCard><SettingsAction label="Could not load your project" hint={props.loadError} actionLabel="Try again" onPress={props.onRetry} disabled={Boolean(pending)} /></SettingsCard></SettingsSection> : <>
        {props.loadError && status ? <SettingsSection title="Connection"><SettingsCard><SettingsAction label="Actions are paused" hint={`Project status could not refresh. ${props.loadError}`} actionLabel="Try again" onPress={props.onRetry} disabled={Boolean(pending)} /></SettingsCard></SettingsSection> : null}
        {props.error || props.notice || pending ? <SettingsSection title="Activity"><SettingsCard>
          {props.error ? <SettingsRow label="Operation failed" error={props.error} /> : props.notice ? <SettingsRow label="Completed" hint={props.notice} /> : null}
          {pending ? <SettingsRow label={`${pending}...`} hint="Keep both hosts reachable" /> : null}
        </SettingsCard></SettingsSection> : null}
        {!status ? <>
          <SettingsSection title={step === 0 ? "Project" : step === 1 ? "Host connection" : "Review pair"}>
            <SettingsCard>
              {step === 0 ? <>
                <SettingsAction label={selectedProject?.name ?? "Select a project"} hint={selectedProject?.root ?? "Choose an existing Paseo project on this host"} actionLabel={selectedProject ? "Change project" : "Choose project"} onPress={() => { setSearch(""); setPickerOpen(true); }} disabled={busy} />
                {props.projectsError ? <SettingsRow label="Project list unavailable" error="Open the project picker to try again" /> : null}
              </> : step === 1 ? <>
                <SettingsRow label="Project" hint={`${form.name}\n${form.localRoot}`} />
                {field("sshTarget", "SSH destination", "developer@devbox", "Existing key-based access; use an SSH alias for custom ports")}
                {field("remoteRoot", "Host directory", "/home/developer/projects/app", "An existing directory on the destination host; Node 24 or later required")}
                {field("destinationHostId", "Paseo host ID", "srv_…", "Optional; enables opening the destination workspace")}
              </> : <>
                <SettingsRow label="Project" hint={form.name} />
                <SettingsRow label="This host" hint={form.localRoot} />
                <SettingsRow label="Destination host" hint={`${form.sshTarget}\n${form.remoteRoot}`} />
                <SettingsRow label="Before synchronizing" hint="Stop writers on both hosts and keep an independent backup. Git internals, known credential filenames and generated dependencies are excluded. Setup and original chats are not migrated." />
              </>}
              {step > 0 && !projectReady ? <SettingsRow label="Project unavailable" error="Go back and select a current project. Refresh if needed." /> : null}
              {step > 0 ? <SettingsAction label="Previous step" actionLabel="Back" onPress={() => { setAttempted(false); setStep(step - 1); }} disabled={busy} /> : null}
              {step < 2 ? <SettingsAction label={step === 0 ? "Host connection" : "Review pair"} actionLabel="Continue" onPress={next} disabled={busy || !projectReady} /> : <SettingsAction label="Create project pair" hint="Saving does not copy files or enable automatic sync" actionLabel="Create pair" onPress={() => { setAttempted(true); if (projectReady && !Object.keys(errors).length) props.onSave(form); }} disabled={busy || !projectReady} />}
            </SettingsCard>
          </SettingsSection>
        </> : <>
          <SettingsSection title="Project"><SettingsCard>
            <SettingsRow label={status.pair.name} hint={statusLabel(status.state, status.lastSync)} />
            <SettingsRow label="This host" hint={status.pair.localRoot} />
            <SettingsRow label={status.pair.sshTarget} hint={status.pair.remoteRoot} />
            <SettingsRow label="Last checkpoint" hint={status.lastSync ? new Date(status.lastSync).toLocaleString() : "No checkpoint yet"} />
          </SettingsCard></SettingsSection>
          <SettingsSection title="Synchronization"><SettingsCard>
            <SettingsAction label="Preview changes" hint="Read both directories without changing files" actionLabel="Preview" onPress={props.onPreview} disabled={busy} />
            <SettingsAction label="Synchronize files" hint="Stop agents, terminals and editors writing on either host. Synchronise does not lock them." actionLabel="Synchronize now" onPress={props.onSync} disabled={busy || status.state !== "ready"} />
            <SettingsSwitch label="Automatic catch-up" value={status.pair.autoSync} onValueChange={props.onAutomatic} disabled={busy || status.state !== "ready"} hint="Checks every 60 seconds while this controller is online. Keep off while files are changing." />
          </SettingsCard></SettingsSection>
          {status.state === "blocked" ? <SettingsSection title="Recovery"><SettingsCard>
            <SettingsRow label="Review before continuing" hint="Automatic catch-up is off. Your previous checkpoint is retained." error={status.error} />
            <SettingsRow label="Inspect both hosts" hint="Compare both roots and .synchronise/recovery copies. Preserve both conflict versions and resolve manually. Acknowledging does not restore files or choose a winner." />
            <SettingsSwitch label="I inspected both roots and recovery copies" value={inspected} onValueChange={setInspected} disabled={busy} hint="Preview again after acknowledging" />
            <SettingsAction label="Acknowledge inspection" actionLabel="Acknowledge inspection" onPress={() => { setInspected(false); props.onRecover(); }} disabled={busy || !inspected} />
          </SettingsCard></SettingsSection> : null}
          {props.preview ? <SettingsSection title="Change preview"><SettingsCard>
            <SettingsRow label="Preview snapshot" hint="Synchronizing scans again. Files may have changed since this preview." />
            {paths("To this host", props.preview.toLocal)}{paths("To server", props.preview.toRemote)}{paths("Conflicts", props.preview.conflicts)}
            {props.preview.conflicts.length ? <SettingsRow label="Resolve conflicts before synchronizing" hint="Preserve both versions, resolve manually, then preview again" /> : null}
          </SettingsCard></SettingsSection> : null}
          <SettingsSection title="Continue on the host"><SettingsCard>
            <SettingsSwitch label="Workspace and chat handoff" value={showHandoff} onValueChange={setShowHandoff} hint="Open the destination workspace or start a new chat with context" />
            {showHandoff ? <>
              <SettingsRow label="Verify destination" hint="SSH and Paseo are separate connections. Verify in host settings that the Paseo host is the SSH target and owns the destination directory." />
              {status.pair.destinationHostId ? <SettingsSwitch label={`I verified ${status.pair.destinationHostId}`} value={verified} onValueChange={setVerified} disabled={busy} hint="Applies while this screen is open; the endpoint marker is also checked" /> : null}
              <SettingsAction label="Destination workspace" hint={reason ?? "Open the synchronized directory in Paseo"} actionLabel="Open workspace" onPress={() => props.onOpen(verified ? status.pair.destinationHostId : "")} disabled={busy || Boolean(reason)} />
              {technicalInput("Source agent ID", agentId, setAgentId, "Agent in the paired project")}
              {technicalInput("Destination provider/model", provider, setProvider, "provider/model")}
              <SettingsRow label="New chat, not a session move" hint="Visible user and assistant text is sent to a new agent and its provider. Original sessions, tools, attachments and credentials are not migrated. Configure provider login and dependencies first. Inspect the destination after any creation failure before retrying." />
              <SettingsAction label="Chat handoff" hint={handoffReason ?? "Synchronizes first, then sends context to a new destination chat"} actionLabel="Sync and start new chat" onPress={() => props.onHandoff(agentId.trim(), provider.trim(), verified ? status.pair.destinationHostId : "")} disabled={busy || Boolean(handoffReason) || !agentId.trim() || !provider.includes("/")} />
            </> : null}
          </SettingsCard></SettingsSection>
        </>}
        {status || step > 0 ? <SettingsSection title="Details"><SettingsCard>
          <SettingsSwitch label="Connection details and limits" value={showDetails} onValueChange={setShowDetails} hint="One project pair per controller in this beta" />
          {showDetails ? <>
            {status ? <SettingsRow label="Paseo host" hint={status.pair.destinationHostId || "Not configured"} /> : null}
            <SettingsRow label="Synchronization limits" hint="5,000 files, 8 MiB per file and 32 MiB per snapshot. Symlinks and special files are rejected. Known credential filenames and generated dependencies are excluded; arbitrary secret content is not detected." />
            <SettingsRow label="Local-first copies" hint="The host retains its copy. This controller must reconnect for changes to return. Dependencies, credentials, processes and identical operating-system setup are not copied." />
          </> : null}
        </SettingsCard></SettingsSection> : null}
      </>}
    </View>
  </ScrollView>
    <Modal title="Choose project" open={pickerOpen} onOpenChange={setPickerOpen}>
      <Modal.Content>
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, backgroundColor: c.surface1, borderWidth: 1, borderColor: c.border, borderRadius: 8 }}>
            <Icon name="Search" size={16} color={c.foregroundMuted} />
            <TextInput key={pickerOpen ? "open-search" : "closed-search"} accessibilityLabel="Search projects" placeholder="Search projects..." value={search} onChangeText={setSearch} autoFocus autoCapitalize="none" autoCorrect={false} editable={!busy}
              placeholderTextColor={c.foregroundMuted} style={{ flex: 1, minWidth: 0, minHeight: layout.compact ? 44 : 36, paddingVertical: 8, color: c.foreground, fontSize: 14 }} />
          </View>
        {props.projectsLoading ? <SettingsRow label="Loading projects..." /> : props.projectsError ? <SettingsAction label="Could not load projects" error={props.projectsError} actionLabel="Try again" onPress={props.onRefreshProjects} disabled={busy} /> : props.projects.length === 0 ? <SettingsAction label="No projects registered on this host" hint="Add a project in Paseo, then refresh. Manual paths are not supported" actionLabel="Refresh projects" onPress={props.onRefreshProjects} disabled={busy} /> : filteredProjects.length === 0 ? <SettingsRow label="No matching projects" hint="Try a different name or path" /> : <View>
          {filteredProjects.map((project) => <ProjectResult key={project.id} project={project} selected={selectedProject?.id === project.id} disabled={busy || Boolean(props.projectsError) || props.projectsLoading} theme={props.theme} onSelect={() => {
            const current = props.projects.find((entry) => entry.id === project.id && entry.name === project.name && entry.root === project.root);
            if (!current || busy || props.projectsError || props.projectsLoading) return;
            setForm((previous) => ({ ...previous, projectId: current.id, name: current.name, localRoot: current.root }));
            setPickerOpen(false);
          }} />)}
        </View>}
        </View>
      </Modal.Content>
    </Modal>
  </>;
}
