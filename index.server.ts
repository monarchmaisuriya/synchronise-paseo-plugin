import type { PluginServerContext } from "@getpaseo/plugin/server";
import { listPairs, savePair, previewPair, syncPair, setAutomatic, recoverPair, verifyDestination } from "./shared/contracts.ts";
import { SyncService } from "./server/service.ts";
import { resolveProject } from "./server/project-selection.ts";

export default function contribute(server: PluginServerContext) {
  const service = new SyncService();
  let stopped = false;
  const ready = service.open().then(() => { if (!stopped) service.start(); });
  void ready.catch((error) => console.error(`Synchronise initialization failed: ${error.message}`));
  server.handle(listPairs, async () => { await ready; return service.list(); });
  server.handle(savePair, async (input, { paseo }) => {
    await ready;
    const { projects } = await paseo.projects.list();
    const project = resolveProject(input, projects.map((entry) => ({ id: entry.projectId, name: entry.projectDisplayName, root: entry.projectRootPath })));
    return service.add({ ...input, name: project.name, localRoot: project.root });
  });
  server.handle(previewPair, async ({ id }) => { await ready; return service.preview(id); });
  server.handle(syncPair, async ({ id }) => { await ready; return service.sync(id); });
  server.handle(setAutomatic, async ({ id, enabled }) => { await ready; return service.automatic(id, enabled); });
  server.handle(recoverPair, async ({ id }) => { await ready; return service.acknowledge(id); });
  server.handle(verifyDestination, async ({ id }) => { await ready; return service.destination(id); });
  return () => { stopped = true; service.stop(); };
}
