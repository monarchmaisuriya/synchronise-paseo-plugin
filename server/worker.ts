import { scan, apply, validate, normalizeChanges } from "./engine.ts";
import { lstat, realpath, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { Change } from "./engine.ts";

const limit = 48 * 1024 * 1024;
let input = "";
try {
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) {
    input += chunk.toString();
    if (Buffer.byteLength(input) > limit) throw new Error("Worker request exceeds 48 MiB");
  }
  const request = JSON.parse(input);
  if (request.version !== 1 || typeof request.root !== "string") throw new Error("Expected worker protocol version 1 and root");
  let result: unknown;
  if (request.action === "identity") {
    await scan(request.root);
    const marker = join(request.root, ".synchronise-endpoint");
    try {
      const info = await lstat(marker);
      if (!info.isFile() || info.isSymbolicLink() || info.size > 100) throw new Error("Unsafe endpoint identity marker");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      await writeFile(marker, randomUUID(), { flag: "wx", mode: 0o600 });
    }
    const identity = (await readFile(marker, "utf8")).trim();
    if (!/^[a-f0-9-]{36}$/.test(identity)) throw new Error("Invalid endpoint identity marker");
    result = { identity, root: await realpath(request.root) };
  } else if (request.action === "scan") {
    result = await scan(request.root);
  } else if (["apply", "validate"].includes(request.action) && Array.isArray(request.changes) && typeof request.operationId === "string") {
    const changes = normalizeChanges(request.changes);
    if (request.action === "validate") await validate(request.root, changes);
    else await apply(request.root, changes, request.operationId);
    result = true;
  } else {
    throw new Error("Expected scan or apply worker action");
  }
  process.stdout.write(JSON.stringify({ version: 1, ok: true, result }));
} catch (error) {
  process.stdout.write(JSON.stringify({ version: 1, ok: false, error: error instanceof Error ? error.message : String(error) }));
  process.exitCode = 1;
}
