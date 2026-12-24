import { copyFile, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// Adds src/scripts/search.js to every page that has the search field.
export const addSearchMotion = async ({ root, output, basePath }) => {
  await copyFile(path.join(root, "src", "scripts", "search.js"), path.join(output, "search.js"));
  const tag = `<script defer src="${basePath.replace(/\/?$/, "/")}search.js"></script></body>`;
  const pages = (await readdir(output, { recursive: true })).filter((file) => file.endsWith(".html"));
  await Promise.all(pages.map(async (page) => {
    const file = path.join(output, page);
    const html = await readFile(file, "utf8");
    if (html.includes("<site-search")) await writeFile(file, html.replace("</body>", tag));
  }));
};
