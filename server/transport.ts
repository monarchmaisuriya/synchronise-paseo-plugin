import { spawn } from "node:child_process";
import { workerSource } from "./worker-source.ts";
import type { Change, Snapshot } from "./engine.ts";

export type WorkerRequest = { version: 1; root: string; action: "scan" | "identity" } | {
  version: 1; root: string; action: "apply" | "validate"; changes: Change[]; operationId: string;
};
export type Transport = (target: string, request: WorkerRequest) => Promise<unknown>;

export function workerCommand(target: string) {
  if (target !== "local-test" && !/^(?:[A-Za-z0-9_][A-Za-z0-9_.-]*@)?[A-Za-z0-9][A-Za-z0-9.-]*$/.test(target)) {
    throw new Error("Expected an SSH hostname or user@hostname without flags");
  }
  const encoded = Buffer.from(workerSource).toString("base64");
  const program = `import("data:text/javascript;base64,${encoded}")`;
  const command = target === "local-test" ? process.execPath : "ssh";
  const args = target === "local-test" ? ["--input-type=module", "-e", program] : [
    "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=15",
    "--", target, `node --input-type=module -e '${program}'`,
  ];
  return { command, args };
}
export const runWorker: Transport = async (target, request) => {
  const input = JSON.stringify(request);
  if (Buffer.byteLength(input) > 48 * 1024 * 1024) throw new Error("Worker request exceeds 48 MiB before launch");
  const { command, args } = workerCommand(target);
  return await new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    let output = "";
    let diagnostic = "";
    let failure: Error | null = null;
    const stop = (error: Error) => { failure ??= error; child.kill("SIGKILL"); };
    const timeout = setTimeout(() => stop(new Error("Worker exceeded 120-second deadline; inspect destination before retrying")), 120_000);
    child.stdout.on("data", (chunk: string) => {
      output += chunk.toString();
      if (Buffer.byteLength(output) > 48 * 1024 * 1024) stop(new Error("Worker output exceeds 48 MiB"));
    });
    child.stderr.on("data", (chunk: string) => { diagnostic = (diagnostic + chunk).slice(-2000); });
    child.once("error", (error) => { clearTimeout(timeout); reject(error); });
    child.stdin.on("error", (error) => { failure ??= error; });
    child.once("close", (code) => {
      clearTimeout(timeout);
      if (failure) { reject(failure); return; }
      try {
        const response = JSON.parse(output);
        if (response.version !== 1 || response.ok !== true || code !== 0) {
          throw new Error(response.error || `Worker exited ${code}: ${diagnostic}`);
        }
        resolve(response.result);
      } catch (error) {
        reject(new Error(`Worker failed: ${error instanceof Error ? error.message : String(error)}${diagnostic ? ` (${diagnostic})` : ""}`));
      }
    });
    child.stdin.end(input);
  });
};

export async function remoteScan(transport: Transport, target: string, root: string): Promise<Snapshot> {
  const value = await transport(target, { version: 1, root, action: "scan" });
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Worker returned an invalid snapshot");
  return value as Snapshot;
}
