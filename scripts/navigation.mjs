import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

// Adds what the site generator has no option for: a path for beginners on the home page, and on each API overview the
// globals to start with and a one-sentence summary per entry. navigation.config.json holds the choices.

const escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const insert = (html, marker, content, where) => {
  const at = html.indexOf(marker);
  if (at === -1) throw new Error(`The generated page has no ${marker}; update scripts/navigation.mjs`);
  const position = where === "after" ? at + marker.length : at;
  return html.slice(0, position) + content + html.slice(position);
};

const improveHome = async ({ output, base, steps, tasks }) => {
  const url = async ({ guide }) => {
    if (!(await stat(path.join(output, "guides", guide, "index.html")).catch(() => null))) throw new Error(`navigation.config.json names a missing guide: ${guide}`);
    return `${base}guides/${guide}/`;
  };
  const stepItems = await Promise.all(steps.map(async (step) => `<li><a href="${await url(step)}"><strong>${escapeHtml(step.title)}</strong><span>${escapeHtml(step.text)}</span></a></li>`));
  const taskItems = await Promise.all(tasks.map(async (task) => `<li><a href="${await url(task)}">${escapeHtml(task.title)}</a></li>`));
  const file = path.join(output, "index.html");
  const html = await readFile(file, "utf8");
  await writeFile(file, insert(html, '<section class="mh-home-targets"', `<section class="docs-start" aria-labelledby="docs-start-title">
<div class="mh-section-heading"><h2 id="docs-start-title">Start with these four guides</h2></div>
<ol class="docs-steps">${stepItems.join("")}</ol>
</section>
<section class="docs-start" aria-labelledby="docs-tasks-title">
<div class="mh-section-heading"><h2 id="docs-tasks-title">What do you want to do?</h2></div>
<ul class="docs-tasks">${taskItems.join("")}</ul>
<p class="docs-more"><a href="${base}guides/overview/">See every guide</a></p>
</section>
`, "before"));
};

const improveReference = async ({ output, base, target, entries }) => {
  const { children } = JSON.parse(await readFile(path.join(output, "api", `${target}.json`), "utf8"));
  if (!children?.length) {
    console.warn(`api/${target}.json has no entries, so the ${target} API overview is left as generated.`);
    return;
  }
  const summaries = new Map();
  for (const { name, comment, type, signatures } of children) {
    const parts = (comment ?? signatures?.[0]?.comment ?? type?.declaration?.comment)?.summary ?? [];
    const text = parts.map((part) => part.text).join("").replace(/`/g, "").replace(/\s+/g, " ").trim();
    const sentence = /^.*?[.!?](?=\s+[A-Z]|$)/.exec(text)?.[0] ?? text;
    if (sentence) summaries.set(name, sentence);
  }

  const file = path.join(output, "reference", target, "index.html");
  const links = new Map();
  const html = (await readFile(file, "utf8"))
    .replace(/(<h1 id="_top"[^>]*>)[^<]*(Server|Client) API v([\d.]+)(<\/h1>)/i, '$1$2 API <small>$3</small>$4')
    // The page title already says this.
    .replace(/(<div class="sl-markdown-content">)<p><strong>[^<]*<\/strong><\/p>\s*<hr>/, "$1")
    .replace(/<li><a href="((?:classes|interfaces|variables|functions|type-aliases|enumerations)\/[^"]+)">([^<]+)<\/a><\/li>/g, (item, href, name) => {
      if (!links.has(name) || href.startsWith("variables/")) links.set(name, href);
      const summary = summaries.get(name);
      return summary ? `<li><a href="${href}">${name}</a><span class="docs-summary">${escapeHtml(summary)}</span></li>` : item;
    });
  const items = entries.map(({ name, text }) => {
    if (!links.has(name)) throw new Error(`navigation.config.json names ${name}, which the ${target} API does not have`);
    return `<li><a href="${links.get(name)}"><strong>${name}</strong><span>${escapeHtml(text)}</span></a></li>`;
  });
  const start = `<section class="docs-start-api not-content" aria-label="Where to start">
<p>New to the API? The <a href="${base}guides/overview/">guides</a> explain how to use it. These are good places to start:</p>
<ul class="docs-steps">${items.join("")}</ul>
</section>
`;
  await writeFile(file, insert(html, '<div class="sl-markdown-content">', start, "after"));
};

// Marks where an entry is declared, so the style sheet can keep it out of the way of its description.
const markSources = async (directory) => {
  const files = (await readdir(directory, { recursive: true })).filter((file) => path.basename(file) === "index.html");
  await Promise.all(files.map(async (name) => {
    const file = path.join(directory, name);
    const html = await readFile(file, "utf8");
    const marked = html.replaceAll("<p>Defined in: ", '<p class="docs-source">Defined in: ');
    if (marked !== html) await writeFile(file, marked);
  }));
};

export const improveNavigation = async ({ root, output, basePath }) => {
  const { steps, tasks, reference } = JSON.parse(await readFile(path.join(root, "navigation.config.json"), "utf8"));
  const base = basePath.endsWith("/") ? basePath : `${basePath}/`;
  await improveHome({ output, base, steps, tasks });
  for (const [target, entries] of Object.entries(reference)) {
    await improveReference({ output, base, target, entries });
    await markSources(path.join(output, "reference", target));
  }
};
