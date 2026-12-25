import { createServer } from "node:http";
import { watch } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { writeAiIndex } from "./ai_index.mjs";
import { createPublicContract } from "./public_contract.mjs";
import { addSearchMotion } from "./search.mjs";
import { syncContract } from "./sync_contract.mjs";
import { improveNavigation } from "./navigation.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cache = path.join(root, ".cache");
const command = process.argv[2];
const ignored = new Set([".cache", ".git", "dist", "node_modules"]);
const targetName = /^[a-z0-9][a-z0-9-]{0,63}$/;

// Asynchronous, so the preview keeps serving the current pages while the next ones are generated.
const run = (executable, args) => new Promise((resolve, reject) => {
  const child = spawn(executable, args, { cwd: root, env: process.env, stdio: "inherit" });
  child.once("error", reject);
  child.once("exit", (status) => (status === 0 ? resolve() : reject(new Error(`${executable} exited with status ${status}`))));
});

// On Windows, spawn cannot start pnpm's .cmd file by name, and the paths pnpm dlx creates are too long for the
// generator, so run it through the npx that comes with Node.js.
const runPackage = (spec, args) => {
  if (process.platform !== "win32") return run("pnpm", ["dlx", spec, ...args]);
  const npx = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npx-cli.js");
  return run(process.execPath, [npx, "--yes", spec, ...args]);
};

const createRenderConfig = async (contractRoot) => {
  const [site, reference] = await Promise.all([
    readFile(path.join(root, "docs.config.json"), "utf8").then(JSON.parse),
    readFile(path.join(contractRoot, "reference.config.json"), "utf8").then(JSON.parse),
  ]);
  const { servicesCliVersion, ...publicConfig } = site;
  if (publicConfig.targets !== undefined) throw new Error("docs.config.json must not define scripting API targets");
  if (!reference || reference.schemaVersion !== 1 || !reference.targets || typeof reference.targets !== "object" || Array.isArray(reference.targets) || !Object.keys(reference.targets).length) throw new Error("Scripting contract reference.config.json is invalid");
  if (typeof servicesCliVersion !== "string" || !/^[0-9A-Za-z.+-]+$/.test(servicesCliVersion)) throw new Error("docs.config.json has an invalid servicesCliVersion");
  for (const [name, target] of Object.entries(reference.targets)) {
    if (!targetName.test(name) || !target || typeof target !== "object" || typeof target.label !== "string" || typeof target.description !== "string" || target.entryPoint !== `targets/${name}/api.d.ts` || target.tsconfig !== `targets/${name}/tsconfig.json`) {
      throw new Error(`Scripting contract target ${name} is invalid`);
    }
  }
  const targets = Object.fromEntries(Object.entries(reference.targets).map(([name, target]) => [name, {
    label: target.label,
    description: target.description,
    entryPoint: path.resolve(contractRoot, target.entryPoint),
    tsconfig: path.resolve(contractRoot, target.tsconfig),
  }]));
  const config = {
    ...publicConfig,
    logo: publicConfig.logo ? path.resolve(root, publicConfig.logo) : undefined,
    theme: publicConfig.theme ? path.resolve(root, publicConfig.theme) : undefined,
    targets,
  };
  await mkdir(cache, { recursive: true });
  const configPath = path.join(cache, "render.config.json");
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
  return { configPath, servicesCliVersion };
};

// Links to other sites open in a new tab, so readers keep their place in the docs.
const openExternalLinksInNewTab = async (output) => {
  const ownHosts = new Set(["docs.arcane.mp", new URL(process.env.HOGMP_DOCS_SITE_URL ?? "http://127.0.0.1:4321").host]);
  const pages = (await readdir(output, { recursive: true })).filter((file) => file.endsWith(".html"));
  for (const page of pages) {
    const file = path.join(output, page);
    const html = await readFile(file, "utf8");
    const updated = html.replace(/<a (?![^>]*\btarget=)([^>]*\bhref="(https?:\/\/[^"]+)"[^>]*)>/g, (link, attributes, href) => {
      if (!URL.canParse(href) || ownHosts.has(new URL(href).host)) return link;
      const rel = /\brel=/.test(attributes) ? "" : ' rel="noopener"';
      return `<a ${attributes} target="_blank"${rel}>`;
    });
    if (updated !== html) await writeFile(file, updated);
  }
};

const generate = async (output) => {
  const contractRoot = await createPublicContract(await syncContract());
  const contractManifest = await readFile(path.join(contractRoot, "manifest.json"), "utf8").then(JSON.parse).catch(() => null);
  const contractRevision = contractManifest?.revision ?? "local";
  const contractVersion = contractManifest?.version ?? null;
  await mkdir(cache, { recursive: true });
  await writeFile(path.join(cache, "contract-revision"), `${contractRevision}\n`);
  const { configPath, servicesCliVersion } = await createRenderConfig(contractRoot);
  const contentRevision = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).stdout.trim() || "working-tree";
  const args = ["docs", "generate", "--config", configPath, "--out", output, "--content-root", root, "--content-revision", contentRevision, "--site-url", process.env.HOGMP_DOCS_SITE_URL ?? "http://127.0.0.1:4321", "--base-path", process.env.HOGMP_DOCS_BASE_PATH ?? "/"];
  if (contractVersion) args.push("--contract-version", contractVersion);
  const localCli = process.env.MAFIAHUB_SERVICES_CLI_ENTRYPOINT;
  if (localCli) await run(process.execPath, [path.resolve(localCli), ...args]);
  else await runPackage(`@mafiahub/services-cli@${servicesCliVersion}`, args);
  const manifestPath = path.join(output, "manifest.json");
  await addSearchMotion({ root, output, basePath: process.env.HOGMP_DOCS_BASE_PATH ?? "/" });
  const siteManifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await improveNavigation({ root, output, basePath: siteManifest.renderer.basePath });
  siteManifest.sources.reference.revision = contractRevision;
  await writeAiIndex({ root, contractRoot, output, siteUrl: siteManifest.renderer.siteUrl, basePath: siteManifest.renderer.basePath, version: contractVersion });
  siteManifest.sources.reference.channel = process.env.HOGMP_CONTRACT_CHANNEL ?? "testing";
  await writeFile(manifestPath, `${JSON.stringify(siteManifest, null, 2)}\n`);
  await openExternalLinksInNewTab(output);
};

const serve = async () => {
  let generation = 0;
  let current = path.join(cache, "preview-0");
  const clients = new Set();
  const rebuild = async () => {
    const next = path.join(cache, `preview-${++generation}`);
    await generate(next);
    const previous = current;
    current = next;
    if (previous !== next) await rm(previous, { recursive: true, force: true });
    for (const response of clients) response.write("data: reload\n\n");
    console.log("Documentation preview refreshed.");
  };
  await rebuild();

  const server = createServer(async (request, response) => {
    if (request.url === "/__reload") {
      response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      response.write("data: ready\n\n");
      clients.add(response);
      request.on("close", () => clients.delete(response));
      return;
    }
    try {
      const pathname = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
      const relative = pathname.endsWith("/") ? `${pathname}index.html` : pathname;
      const candidate = path.resolve(current, `.${relative}`);
      if (!candidate.startsWith(`${path.resolve(current)}${path.sep}`)) throw new Error("unsafe path");
      const file = (await stat(candidate).catch(() => null))?.isFile() ? candidate : path.join(candidate, "index.html");
      let body = await readFile(file);
      // The header links name the public site; keep them in the preview, where new pages already exist.
      if (file.endsWith(".html")) body = Buffer.from(body.toString("utf8").replaceAll('href="https://docs.arcane.mp/', 'href="/'));
      const extension = path.extname(file).toLowerCase();
      if (extension === ".html") body = Buffer.from(body.toString("utf8").replace("</body>", '<script>new EventSource("/__reload").onmessage=(event)=>{if(event.data==="reload")location.reload()}</script></body>'));
      const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".md": "text/markdown; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8", ".webp": "image/webp" };
      response.writeHead(200, { "Content-Type": types[extension] ?? "application/octet-stream" });
      response.end(body);
    } catch {
      response.writeHead(404).end("Not found");
    }
  });
  server.listen(4321, "127.0.0.1", () => console.log("Production documentation preview: http://127.0.0.1:4321/"));

  let timer;
  let rebuilding = false;
  const watcher = watch(root, { recursive: true }, (_event, filename) => {
    if (!filename || filename.split(path.sep).some((segment) => ignored.has(segment))) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (rebuilding) return;
      rebuilding = true;
      try { await rebuild(); } catch (error) { console.error(`Preview rebuild failed: ${error instanceof Error ? error.message : error}`); }
      finally { rebuilding = false; }
    }, 250);
  });
  const shutdown = () => { watcher.close(); server.close(); };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
};

if (command === "build") await generate(path.join(root, "dist"));
else if (command === "dev") await serve();
else throw new Error("Usage: node scripts/docs.mjs <build|dev>");
