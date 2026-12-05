import { build } from "esbuild";
import { writeFile } from "node:fs/promises";

const output = await build({
  entryPoints: ["server/worker.ts"],
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  write: false,
});
const source = output.outputFiles[0].text;
await writeFile("server/worker-source.ts", `// Bundled worker; rebuild with npm run build.\nexport const workerSource = ${JSON.stringify(source)};\n`);
console.log("Built dependency-free Node 24 worker");
