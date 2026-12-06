import { build } from "esbuild";
import { createServer } from "node:http";
const result = await build({ entryPoints: ["scripts/preview-ui.tsx"], bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", alias: { "react-native": "react-native-web", "@getpaseo/plugin/client/ui": "./scripts/preview-host.tsx" }, define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" }, loader: { ".js": "jsx" } });
const js = result.outputFiles[0].text;
createServer((request, response) => {
  if (request.url === "/preview.js") { response.writeHead(200, { "Content-Type": "text/javascript" }); response.end(js); return; }
  response.writeHead(200, { "Content-Type": "text/html" });
  response.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Synchronise interface preview</title><style>html,body,#root{height:100%;}*{box-sizing:border-box}button:focus-visible,input:focus-visible{outline:2px solid #87aaff;outline-offset:3px}</style></head><body><div id="root"></div><script src="/preview.js"></script></body></html>');
}).listen(6786, "127.0.0.1", () => console.log("Synthetic interface fixture: http://127.0.0.1:6786"));
