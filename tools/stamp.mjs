// Give every module, script and stylesheet address in dist/ one content
// version, so a browser can never run old files with new ones. Only dist/ is
// changed. The public manifest, bridge and .well-known addresses stay as they
// are for other sites: only what those files and the pages load is stamped.
// Taking the "?v=" stamps out gives back exactly what build_network wrote.

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { COPY } from "../shared/copy.mjs";

// A quoted address after from, import, import( or new URL(.
const IN_SCRIPT = /((?:\bfrom|\bimport)\s*\(?\s*|\bnew URL\(\s*)(["'])([^"'\n?#]+\.(?:js|mjs|json))\2/g;
// new URL("./saved/" + id + ".json", import.meta.url)
const JSON_TAIL = /(["'])\.json\1(?=\s*,\s*import\.meta\.url)/g;
// The runtime fetches a site's own manifest and links file by name.
const FETCHED = [
  /(\bconst url = `\$\{base\}\/agent-manifest\.json)(?=`)/g,
  /(\bfetch(?:Impl)?\(`\$\{(?:base|url\.origin)\}\/agent-manifest\.json)(?=`)/g,
  /(\bresolveUrl\(base, "\/links\.json)(?=")/g,
];
// The runtime's own default for its worker: || "/runtime/sandbox-worker.js"
const WORKER = /(\|\| "\/runtime\/sandbox-worker\.js)(?=")/g;
// <script src> and <link href>.
const IN_PAGE = /(\s(?:src|href)=)(["'])([^"'?#:]+\.(?:js|mjs|css))\2/g;
const STATIC_IMPORT = /^(?:import|export)\b[^"']*?["'](\.[^"'?]+)["']|^\} from ["'](\.[^"'?]+)["']/gm;

async function filesUnder(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const lists = await Promise.all(entries.map((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(full) : [full];
  }));
  return lists.flat().sort();
}

/** One hash for the whole site build: every file's path and bytes. */
export async function buildHash(dist) {
  // The stamping rules change what is served too, so they are part of it.
  const hash = createHash("sha256").update(await readFile(new URL(import.meta.url)));
  for (const file of await filesUnder(dist)) {
    hash.update(path.relative(dist, file).split(path.sep).join("/") + "\0");
    hash.update(await readFile(file));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 12);
}

// The desk's own modules that load with the page: its entry and what that
// imports, without the vendored runtime.
async function pageModules(desk, entry) {
  const found = new Set();
  const queue = [entry];
  while (queue.length) {
    const name = queue.pop();
    if (found.has(name) || name.startsWith("runtime/")) continue;
    found.add(name);
    const source = await readFile(path.join(desk, name), "utf8");
    for (const match of source.matchAll(STATIC_IMPORT)) {
      queue.push(path.posix.join(path.posix.dirname(name), match[1] || match[2]));
    }
  }
  return [...found].sort();
}

function stampScript(file, source, build) {
  const dir = path.dirname(file);
  return source
    .replace(IN_SCRIPT, (all, lead, quote, address) => {
      const named = lead.startsWith("new URL") || address.startsWith(".");
      return named && existsSync(path.resolve(dir, address)) ? `${lead}${quote}${address}?v=${build}${quote}` : all;
    })
    .replace(JSON_TAIL, (all, quote) => `${quote}.json?v=${build}${quote}`)
    .replace(FETCHED[0], `$1?v=${build}`)
    .replace(FETCHED[1], `$1?v=${build}`)
    .replace(FETCHED[2], `$1?v=${build}`)
    .replace(WORKER, `$1?v=${build}`);
}

// A manifest names the action module and the network file a page loads. The
// text is edited in place so nothing else in the file changes.
function stampManifest(file, source, build) {
  const manifest = JSON.parse(source);
  const names = [manifest.actions?.module, ...(manifest.networks || []).map((network) => network.hocon)];
  return names.filter((name) => name && existsSync(path.resolve(path.dirname(file), name))).reduce(
    (text, name) => text.replaceAll(JSON.stringify(name), JSON.stringify(`${name}?v=${build}`)),
    source,
  );
}

/**
 * Stamp the assembled sites.
 *
 * :param dist: The dist folder.
 * :return: The build version.
 */
export async function stampSite(dist) {
  const build = await buildHash(dist);
  const desk = path.join(dist, "desk");
  const modules = await pageModules(desk, "site.js");
  for (const file of await filesUnder(dist)) {
    const name = path.basename(file);
    if (/\.(js|mjs)$/.test(name)) {
      let text = stampScript(file, await readFile(file, "utf8"), build);
      const inDesk = path.relative(desk, file).split(path.sep).join("/");
      if (modules.includes(inDesk)) {
        text = `;(globalThis.deskBuilds ??= new Map()).set(${JSON.stringify(inDesk)}, "${build}");\n${text}`;
      }
      await writeFile(file, text);
    } else if (name.endsWith(".html")) {
      const dir = path.dirname(file);
      const text = (await readFile(file, "utf8"))
        .replace(IN_PAGE, (all, lead, quote, address) => (
          existsSync(path.resolve(dir, address)) ? `${lead}${quote}${address}?v=${build}${quote}` : all
        ))
        .replaceAll("%%BUILD_FILES%%", modules.join(" "))
        .replaceAll("%%VERSION_LABEL%%", COPY["desk.dash"].versionLabel.text.replace("{v}", build.slice(0, 6)))
        .replaceAll("%%BUILD%%", build);
      await writeFile(file, text);
    } else if (name === "agent-manifest.json") {
      await writeFile(file, stampManifest(file, await readFile(file, "utf8"), build));
    }
  }
  return build;
}
