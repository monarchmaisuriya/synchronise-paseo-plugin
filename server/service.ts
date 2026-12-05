import { mkdir, readFile, rename, writeFile, lstat } from "node:fs/promises";
import { join, resolve, relative, isAbsolute, sep } from "node:path";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
import { pairInput, pairSchema } from "../shared/contracts.ts";
import type { Pair } from "../shared/contracts.ts";
import { scan, apply, validate, reconcile, stamps, validateBaseline, normalizeChanges } from "./engine.ts";
import type { Baseline, Plan } from "./engine.ts";
import { remoteScan, runWorker } from "./transport.ts";
import type { Transport } from "./transport.ts";
import { z } from "zod";

type RecordState = { pair: Pair; baseline: Baseline; remoteIdentity?: string; state: "ready" | "syncing" | "blocked"; lastSync: string | null; error: string | null; operation?: { id: string; plan: Plan; localRoot: string; remoteRoot: string } };
function contains(parent: string, child: string) {
  const path = relative(parent, child);
  return path === "" || (path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path));
}
function overlaps(left: string, right: string) { return contains(left, right) || contains(right, left); }
export class SyncService {
  private records = new Map<string, RecordState>();
  private busy = new Set<string>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private settingsBusy = new Set<string>();
  private configurationBusy = false;
  private directory: string;
  private transport: Transport;
  constructor(directory = join(homedir(), ".synchronise-paseo"), transport: Transport = runWorker) {
    this.directory = directory;
    this.transport = transport;
  }

  async open() {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const info = await lstat(this.directory);
    if (info.isSymbolicLink() || !info.isDirectory()) throw new Error("Synchronise state must be a real directory");
    let content: string;
    try { content = await readFile(join(this.directory, "pairs.json"), "utf8"); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return; throw error; }
    const stamp = z.object({ hash: z.string().regex(/^[a-f0-9]{64}$/), executable: z.boolean() });
    const decoded = JSON.parse(content);
    if (decoded?.version !== 1 || !Array.isArray(decoded?.records)) throw new Error("Unsupported Synchronise state format");
    const saved = z.object({ version: z.literal(1), records: z.array(z.object({
      pair: pairSchema, baseline: z.record(z.string(), stamp), remoteIdentity: z.string().uuid().optional(), state: z.enum(["ready", "syncing", "blocked"]),
      lastSync: z.string().nullable(), error: z.string().nullable(), operation: z.object({
        id: z.string().uuid(), plan: z.object({ local: z.array(z.unknown()), remote: z.array(z.unknown()), conflicts: z.array(z.string()) }),
        localRoot: z.string(), remoteRoot: z.string(),
      }).optional(),
    })) }).parse(decoded);
    if (saved.records.length > 1) throw new Error("Initial beta supports one project pair per controller");
    const validated = new Map<string, RecordState>();
    for (const entry of saved.records) {
      const pair = pairSchema.parse(entry.pair);
      if (!entry.baseline || typeof entry.baseline !== "object" || !["ready", "syncing", "blocked"].includes(entry.state)) throw new Error("Invalid saved pair state");
      const record = { ...entry, pair } as RecordState;
      validateBaseline(record.baseline);
      if (validated.has(pair.id)) throw new Error("Duplicate pair identity in saved state");
      if (overlaps(resolve(pair.localRoot), resolve(this.directory))) throw new Error("Saved project root overlaps Synchronise state");
      if (!pair.remoteRoot.startsWith("/") || pair.remoteRoot.includes("\0")) throw new Error("Saved remote root must be an absolute path");
      if (record.operation) {
        if (record.operation.localRoot !== pair.localRoot || record.operation.remoteRoot !== pair.remoteRoot) throw new Error("Saved operation roots differ from pair");
        normalizeChanges(record.operation.plan.local);
        normalizeChanges(record.operation.plan.remote);
      }
      if (record.state === "syncing" || record.operation) { record.state = "blocked"; record.pair.autoSync = false; record.error = "Previous sync was interrupted. Inspect recovery copies and both roots before acknowledging."; }
      validated.set(pair.id, record);
    }
    this.records = validated;
  }

  private persist() {
    const next = this.writing.then(() => this.writeState());
    this.writing = next.catch(() => {});
    return next;
  }
  private async writeState() {
    const target = join(this.directory, "pairs.json");
    const temporary = join(this.directory, `${randomUUID()}.tmp`);
    await writeFile(temporary, JSON.stringify({ version: 1, records: [...this.records.values()] }), { mode: 0o600, flag: "wx" });
    await rename(temporary, target);
  }
  list() { return [...this.records.values()].map(({ baseline, operation, ...status }) => status); }
  private record(id: string) {
    const record = this.records.get(id);
    if (!record) throw new Error("Synchronization pair does not exist");
    return record;
  }
  async add(input: unknown) {
    if (this.configurationBusy) throw new Error("Pair configuration is already being changed");
    this.configurationBusy = true;
    try {
    const pair = pairSchema.parse({ ...pairInput.parse(input), id: randomUUID() });
    if (this.records.size >= 1) throw new Error("Initial beta supports one project pair per controller");
    if (!pair.remoteRoot.startsWith("/") || pair.remoteRoot.includes("\0")) throw new Error("Remote directory must be an absolute POSIX path");
    await scan(pair.localRoot);
    const root = resolve(pair.localRoot);
    const stateRoot = resolve(this.directory);
    if (overlaps(root, stateRoot)) throw new Error("Project root must not overlap Synchronise state");
    for (const saved of this.records.values()) {
      const other = resolve(saved.pair.localRoot);
      if (overlaps(root, other)) throw new Error("Local root overlaps another synchronization pair");
      if (saved.pair.sshTarget === pair.sshTarget) {
        const remote = resolve(pair.remoteRoot);
        const otherRemote = resolve(saved.pair.remoteRoot);
        if (overlaps(remote, otherRemote)) throw new Error("Remote root overlaps another synchronization pair");
      }
    }
    const record: RecordState = { pair, baseline: {}, state: "ready", lastSync: null, error: null };
    this.records.set(pair.id, record);
    try { await this.persist(); }
    catch (error) { this.records.delete(pair.id); throw error; }
    const { baseline, operation, ...status } = record;
    return status;
    } finally { this.configurationBusy = false; }
  }
  private async trees(record: RecordState) {
    const local = await scan(record.pair.localRoot);
    const remote = await remoteScan(this.transport, record.pair.sshTarget, record.pair.remoteRoot);
    return { local, remote };
  }
  private async verifyRemote(record: RecordState) {
    const endpoint = z.object({ identity: z.string().uuid(), root: z.string() }).parse(await this.transport(record.pair.sshTarget, { version: 1, root: record.pair.remoteRoot, action: "identity" }));
    if (endpoint.root !== record.pair.remoteRoot) throw new Error("Remote root identity path changed");
    if (record.remoteIdentity && record.remoteIdentity !== endpoint.identity) throw new Error("Remote endpoint identity changed. Do not synchronize until inspected");
    if (!record.remoteIdentity) { record.remoteIdentity = endpoint.identity; await this.persist(); }
  }
  async destination(id: string) {
    const record = this.record(id);
    if (record.state !== "ready" || !record.lastSync || !record.remoteIdentity) throw new Error("Synchronize successfully before verifying destination");
    await this.verifyRemote(record);
    return record.remoteIdentity;
  }
  async preview(id: string) {
    const record = this.record(id);
    const { local, remote } = await this.trees(record);
    const plan = reconcile(local, remote, record.baseline);
    return { toLocal: plan.local.map((c) => c.path), toRemote: plan.remote.map((c) => c.path), conflicts: plan.conflicts };
  }
  async sync(id: string) {
    const record = this.record(id);
    if (this.busy.has(id)) throw new Error("This pair already has an operation in progress");
    if (record.state === "blocked") throw new Error("Pair is blocked. Inspect both roots and recovery copies before acknowledging");
    this.busy.add(id);
    try {
      record.state = "syncing";
      record.error = null;
      await this.persist();
      await this.verifyRemote(record);
      const { local, remote } = await this.trees(record);
      const plan = reconcile(local, remote, record.baseline);
      if (plan.conflicts.length) throw new Error(`Conflicting edits: ${plan.conflicts.join(", ")}. Preserve both versions and resolve manually.`);
      const operationId = randomUUID();
      await validate(record.pair.localRoot, plan.local);
      await this.transport(record.pair.sshTarget, { version: 1, root: record.pair.remoteRoot, action: "validate", changes: plan.remote, operationId });
      record.operation = { id: operationId, plan, localRoot: record.pair.localRoot, remoteRoot: record.pair.remoteRoot };
      await this.persist();
      if (plan.remote.length) await this.transport(record.pair.sshTarget, { version: 1, root: record.pair.remoteRoot, action: "apply", changes: plan.remote, operationId });
      if (plan.local.length) await apply(record.pair.localRoot, plan.local, operationId);
      const final = await this.trees(record);
      const check = reconcile(final.local, final.remote, {});
      if (check.local.length || check.remote.length || check.conflicts.length) throw new Error("Roots changed during synchronization; checkpoint not saved");
      const previousBaseline = record.baseline;
      const previousOperation = record.operation;
      record.baseline = stamps(final.local);
      record.state = "ready";
      record.lastSync = new Date().toISOString();
      delete record.operation;
      try { await this.persist(); }
      catch (error) { record.baseline = previousBaseline; record.operation = previousOperation; throw error; }
      return { toLocal: plan.local.map((c) => c.path), toRemote: plan.remote.map((c) => c.path), conflicts: [] };
    } catch (error) {
      record.state = "blocked";
      record.error = error instanceof Error ? error.message : String(error);
      record.pair.autoSync = false;
      await this.persist();
      throw error;
    } finally { this.busy.delete(id); }
  }
  async automatic(id: string, enabled: boolean) {
    const record = this.record(id);
    if (this.busy.has(id) || this.settingsBusy.has(id) || record.state !== "ready") throw new Error("Pair must be ready before changing automatic sync");
    this.settingsBusy.add(id);
    record.pair.autoSync = enabled;
    try { await this.persist(); }
    catch (error) { record.pair.autoSync = false; throw error; }
    finally { this.settingsBusy.delete(id); }
    return enabled;
  }
  async acknowledge(id: string) {
    const record = this.record(id);
    if (this.busy.has(id)) throw new Error("Cannot acknowledge an active operation");
    const previous = { state: record.state, error: record.error, operation: record.operation };
    record.state = "ready";
    record.error = null;
    record.pair.autoSync = false;
    delete record.operation;
    try { await this.persist(); }
    catch (error) { Object.assign(record, previous); record.pair.autoSync = false; throw error; }
    return true;
  }
  start() {
    this.timer = setInterval(() => {
      for (const record of this.records.values()) {
        if (record.pair.autoSync && record.state === "ready" && !this.busy.has(record.pair.id) && !this.settingsBusy.has(record.pair.id)) {
          void this.sync(record.pair.id).catch((error) => console.error(`Synchronise pair ${record.pair.id} blocked: ${error.message}`));
        }
      }
    }, 60_000);
    this.timer.unref();
  }
  stop() { if (this.timer) clearInterval(this.timer); }
}
