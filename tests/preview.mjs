// Loopback only. No credentials or data are shared with real services.

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fixture } from "./cloud-fixture.mjs";

const dir = resolve("out");
await readFile(resolve(dir, "index.html"));
const port = Number(process.argv[2] || 3148);
const host = `127.0.0.1:${port}`;
const { run, adminCode } = await fixture();
const mime = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".woff2": "font/woff2",
  ".html": "text/html; charset=utf-8",
};
createServer(async (req, res) => {
  try {
    if (req.headers.host !== host) throw Error();
    const url = new URL(req.url, `http://${host}`);
    if (url.pathname === "/api/account" && req.method === "POST") {
      const body = [];
      for await (const chunk of req) body.push(chunk);
      const result = await run(
        new Request(url, { method: "POST", headers: req.headers, body: Buffer.concat(body) }),
      );
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(await result.text());
      return;
    }
    let name = decodeURIComponent(url.pathname);
    if (name === "/") name = "/index.html";
    else if (!extname(name)) name += ".html";
    const path = resolve(dir, `.${name}`);
    if (!path.startsWith(dir + sep) || req.method !== "GET") throw Error();
    const data = await readFile(path);
    res.setHeader("Content-Type", mime[extname(path)] || "text/plain");
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(port, "127.0.0.1", () =>
  console.log(`Local demo http://${host} — temporary owner invitation: ${adminCode}`),
);
