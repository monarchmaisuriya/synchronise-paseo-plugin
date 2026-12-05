import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { Synchronise } from "./client/screen.tsx";

function Sidebar({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return <SidebarRow icon="RefreshCw" active={currentScreen?.screenId === "main"} onPress={() => openScreen({ screenId: "main" })} />;
}
export default function contribute(client: PluginClientContext) {
  client.addScreen({ id: "main", title: "Synchronise", Component: Synchronise });
  client.addSidebarHeaderItem({ id: "main", title: "Synchronise", Component: Sidebar });
  client.addCommandCenterItem({ id: "open-sync", title: "Synchronise projects", icon: "RefreshCw", context: "global", onSelect({ openScreen }) { openScreen({ screenId: "main" }); } });
  return () => {};
}
