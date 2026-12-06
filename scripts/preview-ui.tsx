import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { SyncInterface } from "../client/interface.tsx";
import type { InterfaceProps } from "../client/interface.tsx";
import { PreviewTheme } from "./preview-host.tsx";

const params = new URLSearchParams(location.search);
const light = params.get("theme") === "light";
const scenario = params.get("state") || "paired";
const colors = light ? {
  surface0: "#ffffff", surface1: "#f6f7f9", surface2: "#eceef2", border: "#d7dbe2", foreground: "#171c26", foregroundMuted: "#566174",
  accent: "#2455d6", accentForeground: "#ffffff", statusSuccess: "#187846", statusWarning: "#946200", statusDanger: "#b42332",
} : {
  surface0: "#101216", surface1: "#181b21", surface2: "#242830", border: "#343a46", foreground: "#f0f2f5", foregroundMuted: "#a0a9b8",
  accent: "#b8cdfd", accentForeground: "#142548", statusSuccess: "#79cfa4", statusWarning: "#e4b86c", statusDanger: "#ff9ca8",
};
const example = {
  pair: { id: "11111111-1111-4111-8111-111111111111", name: "Storefront", localRoot: "/Users/developer/projects/storefront", remoteRoot: "/home/developer/projects/storefront", sshTarget: "developer@devbox", destinationHostId: "srv_devbox", autoSync: false },
  state: scenario === "blocked" ? "blocked" as const : "ready" as const, lastSync: "2026-12-06T08:30:00Z",
  error: scenario === "blocked" ? "Conflicting edits: src/checkout.tsx. Preserve both versions and resolve manually." : null,
};
function Preview() {
  const [compact, setCompact] = useState(params.has("compact") || innerWidth < 640);
  React.useEffect(() => { const update = () => setCompact(params.has("compact") || innerWidth < 640); addEventListener("resize", update); return () => removeEventListener("resize", update); }, []);
  const [status, setStatus] = useState<InterfaceProps["status"]>(["empty", "loading", "error"].includes(scenario) ? undefined : example);
  const [preview, setPreview] = useState<InterfaceProps["preview"]>(scenario === "empty" ? null : { toLocal: ["src/components/checkout-summary.tsx", "src/styles/checkout.css"], toRemote: ["package-lock.json", "README.md"], conflicts: scenario === "blocked" ? ["src/checkout.tsx"] : [] });
  const [notice, setNotice] = useState("");
  return <SyncInterface theme={{ colors }} layout={{ compact, platform: "web" }} status={status} loading={scenario === "loading"} loadError={scenario === "error" ? "Example host is offline." : ""} error="" notice={notice} pending="" preview={preview} navigationAvailable
    projects={[{ id: "storefront", name: "Storefront", root: "/Users/developer/projects/storefront" }, { id: "docs", name: "Documentation", root: "/Users/developer/projects/documentation" }, { id: "api", name: "API service", root: "/Users/developer/projects/api-service" }]} projectsLoading={false} projectsError="" onRefreshProjects={() => setNotice("Project list refreshed.")}
    onRetry={() => setNotice("Status refreshed.")} onSave={(form) => { setStatus({ ...example, pair: { ...example.pair, ...form }, lastSync: null }); setPreview(null); }}
    onPreview={() => setPreview({ toLocal: ["src/checkout.tsx"], toRemote: ["README.md"], conflicts: [] })}
    onSync={() => { setPreview(null); setNotice("Checkpoint saved. 1 change to this host, 1 to the server."); }}
    onAutomatic={(enabled) => setStatus(status ? { ...status, pair: { ...status.pair, autoSync: enabled } } : undefined)}
    onRecover={() => { setStatus(status ? { ...status, state: "ready", error: null } : undefined); setPreview(null); setNotice("Acknowledged. Previous checkpoint retained. Preview before synchronizing again."); }}
    onOpen={() => setNotice("Preview harness: workspace navigation boundary reached.")} onHandoff={() => setNotice("Preview harness: new-chat boundary reached. No agent created.")} />;
}
document.body.style.margin = "0";
document.body.style.background = colors.surface0;
createRoot(document.getElementById("root")!).render(<PreviewTheme value={colors}><Preview /></PreviewTheme>);
