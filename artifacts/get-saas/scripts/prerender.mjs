// Writes the real landing page into dist/public/index.html after `vite build`,
// so Google, ChatGPT, Perplexity and anything else that does not run JavaScript
// can read it. The browser app then takes over exactly as before.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const indexPath = path.join(root, "dist/public/index.html");
const { renderLanding } = await import(
  pathToFileURL(path.join(root, "dist/ssr/prerender-entry.js")).href
);

const landing = renderLanding();
if (!landing.includes("<h1")) throw new Error("prerender: landing page has no <h1>");

const slot = '<div id="root"></div>';
const html = await readFile(indexPath, "utf8");
if (html.split(slot).length !== 2) throw new Error("prerender: expected exactly one empty #root");

// The host serves this same file for every path (/login, /app/...). On those,
// clear the landing page before first paint so nobody sees it flash, and drop
// the canonical tag, which is only right for the home page.
const guard =
  '<script>if(location.pathname!=="/"){document.getElementById("root").textContent="";' +
  'var c=document.querySelector(\'link[rel="canonical"]\');if(c)c.remove()}</script>';

await writeFile(indexPath, html.replace(slot, () => `<div id="root">${landing}</div>${guard}`));
console.log(`prerender: wrote ${landing.length} characters of landing HTML`);
