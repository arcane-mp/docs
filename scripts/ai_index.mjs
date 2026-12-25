import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";

// Builds the entry points for AI assistants from the guides and the scripting contract, so they follow every change:
//   /ai/                     what to read and when, with a link to every guide and every API global
//   /ai/<target>/<global>/   the declarations of one global, small enough to read in one request
//   /ai/SKILL.md             a skill that sends an assistant to /ai/
//   /llms.txt                the same index as /ai/, at the address assistants look for
//   /llms-full.txt           every guide in one file
// The home page also gets the sentence to paste into an assistant.

const escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slugify = (name) => name.toLowerCase().replace(/ /g, "-");

const readGuides = async (guidesRoot) => {
  const files = (await readdir(guidesRoot, { recursive: true })).filter((file) => file.endsWith(".md"));
  const guides = await Promise.all(files.map(async (file) => {
    const source = (await readFile(path.join(guidesRoot, file), "utf8")).replace(/\r\n/g, "\n");
    const [, header, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source) ?? [];
    if (!header) throw new Error(`${file} has no front matter`);
    const field = (name) => new RegExp(`^\\s*${name}:\\s*(.+)$`, "m").exec(header)?.[1].trim().replace(/^(["'])(.*)\1$/, "$2") ?? "";
    const parts = file.replace(/\.md$/, "").split(path.sep);
    return {
      title: field("title"),
      description: field("description"),
      order: Number(field("order")) || 0,
      section: parts.length > 1 ? parts[0] : "Start here",
      route: `guides/${parts.map(slugify).join("/")}/`,
      body: body.trim(),
    };
  }));
  return guides.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
};

// Splits a target's declarations into its globals, such as Player or Camera, and the types they use.
const readGlobals = async (contractRoot, target) => {
  const source = await readFile(path.join(contractRoot, "targets", target, "api.d.ts"), "utf8");
  const file = ts.createSourceFile("api.d.ts", source, ts.ScriptTarget.ES2022, true);
  const globals = new Map();
  const types = [];
  const collect = (statements) => {
    for (const statement of statements) {
      if (ts.isExportDeclaration(statement)) continue;
      if (ts.isModuleDeclaration(statement) && statement.name.text === "global" && statement.body && ts.isModuleBlock(statement.body)) {
        collect(statement.body.statements);
        continue;
      }
      const text = source.slice(statement.getFullStart(), statement.end).replace(/^\s*\n/, "").trimEnd();
      // The import gives some shared types another name, such as ServerEntity as BaseEntity.
      if (ts.isImportDeclaration(statement) || ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
        types.push(text);
        continue;
      }
      const name = ts.isVariableStatement(statement) ? statement.declarationList.declarations[0].name.getText(file) : statement.name?.getText(file);
      if (!name) continue;
      const comment = ts.getJSDocCommentsAndTags(statement).find(ts.isJSDoc)?.comment;
      const summary = (ts.getTextOfJSDocComment(comment) ?? "").replace(/\s+/g, " ").split(/(?<=\.)\s/)[0];
      const known = globals.get(name);
      globals.set(name, { name, summary: known?.summary || summary, text: known ? `${known.text}\n\n${text}` : text });
    }
  };
  collect(file.statements);
  return { globals: [...globals.values()].sort((a, b) => a.name.localeCompare(b.name)), types: types.join("\n\n") };
};

const htmlPage = (title, content) => `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title></head>
<body>
${content}
</body>
</html>
`;

const homeSection = (base) => `<section class="docs-ai" aria-label="Use with an AI assistant">
<p>Using an AI assistant? Give it this:</p>
<code id="docs-ai-text">Read ${base}ai/ and follow it to help me with ArcaneMP.</code>
<button type="button" id="docs-ai-copy">Copy</button>
<a href="${new URL(base).pathname}guides/getting-started/ai-assistants/">How it works</a>
</section>
<script>
document.getElementById("docs-ai-copy").addEventListener("click", async ({ currentTarget: button }) => {
  const text = document.getElementById("docs-ai-text");
  try {
    await navigator.clipboard.writeText(text.textContent);
    button.textContent = "Copied";
    setTimeout(() => { button.textContent = "Copy"; }, 2000);
  } catch {
    getSelection().selectAllChildren(text);
  }
});
</script>
`;

const addToHome = async (output, base) => {
  const file = path.join(output, "index.html");
  const html = await readFile(file, "utf8");
  const hero = html.indexOf('<section class="mh-home-hero"');
  const content = html.indexOf('<div class="sl-markdown-content">', hero);
  if (hero === -1 || content === -1) throw new Error("The generated home page has changed; update scripts/ai_index.mjs");
  await writeFile(file, html.slice(0, content) + homeSection(base) + html.slice(content));
};

// The index only uses headings, paragraphs, numbered steps and links.
const markdownToHtml = (markdown) => markdown.split("\n").filter(Boolean).map((line) => {
  const [, mark = "", text] = /^(#{1,3} |- |\d+\. |> )?(.*)$/.exec(line);
  const inline = escapeHtml(text).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  if (mark.startsWith("#")) return `<h${mark.length - 1}>${inline}</h${mark.length - 1}>`;
  return `<p>${mark.startsWith("#") || mark === "> " ? "" : mark}${inline}</p>`;
}).join("\n");

export const writeAiIndex = async ({ root, contractRoot, output, siteUrl, basePath, version }) => {
  const base = new URL(basePath.endsWith("/") ? basePath : `${basePath}/`, siteUrl).href;
  const site = JSON.parse(await readFile(path.join(root, "docs.config.json"), "utf8"));
  const { targets } = JSON.parse(await readFile(path.join(contractRoot, "reference.config.json"), "utf8"));
  const guides = await readGuides(path.join(root, "guides"));
  const write = async (file, text) => {
    const destination = path.join(output, file);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, text);
  };

  const lines = [
    `# ${site.title}`,
    "",
    `> ${site.tagline}`,
    "",
    `Scripting contract version: ${version ?? "local"}. This index is rebuilt with the documentation.`,
    "",
    "## How to use this documentation",
    "",
    "1. Find the guides that match the task in the list below and read them before writing code. They explain behaviour, limits and which side owns what.",
    "2. Open the page of each API global you call, on the side the code runs on, and check its exact names, parameters and return values. Only use what is declared there.",
    "3. Server scripts run in Node.js and own the game state. Client scripts run in a sandboxed V8 context and control one player's presentation and input. A global can exist on one side only, or differ between the two.",
    `4. Treat everything a client sends as untrusted, and check it on the server: see [Authority](${base}guides/core-concepts/authority/).`,
    "5. Say which file each piece of code belongs in, such as `server/main.js` or `client/main.js`.",
    "6. If neither the guides nor the API pages cover something, say so instead of guessing.",
    "",
  ];
  for (const section of new Set(guides.map((guide) => guide.section))) {
    lines.push(`## Guides: ${section}`, "", ...guides.filter((guide) => guide.section === section).map((guide) => `- [${guide.title}](${base}${guide.route}): ${guide.description}`), "");
  }

  const shared = await readFile(path.join(contractRoot, "targets", "shared.d.ts"), "utf8");
  await write("ai/shared-types/index.html", htmlPage("Shared types", `<h1>Shared types</h1>\n<pre>${escapeHtml(shared)}</pre>`));
  for (const [target, { label }] of Object.entries(targets)) {
    const { globals, types } = await readGlobals(contractRoot, target);
    const pages = [...globals];
    if (types) pages.push({ name: "types", summary: "The types the other pages of this list use.", text: types });
    lines.push(`## ${label}`, "");
    const sharedTypes = `<a href="${base}ai/shared-types/">Shared types</a>`;
    const targetTypes = `<a href="${base}ai/${target}/types/">the ${escapeHtml(label)} types</a>`;
    for (const { name, summary, text } of pages) {
      const route = `ai/${target}/${name}/`;
      const elsewhere = types && name !== "types" ? `${targetTypes} or in ${sharedTypes}` : sharedTypes;
      await write(`${route}index.html`, htmlPage(`${name} - ${label}`, `<h1>${escapeHtml(name)} (${escapeHtml(label)})</h1>\n<p>Types that are not declared here are in ${elsewhere}.</p>\n<pre>${escapeHtml(text)}</pre>`));
      lines.push(`- [${name}](${base}${route})${summary ? `: ${summary}` : ""}`);
    }
    lines.push("");
  }
  lines.push("## Shared by both sides", "", `- [Shared types](${base}ai/shared-types/): Option, result and event types both APIs use.`, "");

  await addToHome(output, base);

  const index = lines.join("\n");
  await write("llms.txt", index);
  await write("ai/index.html", htmlPage(`${site.title} for AI assistants`, markdownToHtml(index)));
  await write("llms-full.txt", `# ${site.title}: every guide\n\n${guides.map((guide) => `# ${guide.title}\n\nSource: ${base}${guide.route}\n\n${guide.body}`).join("\n\n---\n\n")}\n`);
  await write("ai/SKILL.md", `---
name: arcanemp-scripting
description: Write, review or debug ArcaneMP resources, the JavaScript and TypeScript scripts of multiplayer Hogwarts Legacy servers. Use it for any question about the ArcaneMP server or client scripting API.
---

# ArcaneMP scripting

The API changes with each release, so read the current documentation instead of relying on memory.

1. Fetch ${base}ai/ first. It lists every guide and every API global, with the rules to follow.
2. Open the guides that match the task, then the page of each global the code calls.
3. Write the code from what those pages say, and link the guides you used.
`);
};
