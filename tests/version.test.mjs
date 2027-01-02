// Every address a built page loads carries the one content version, so a
// browser that keeps old files can never run them with new ones.

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COPY } from "../shared/copy.mjs";
import { BUILD } from "./support/dist.mjs";

const DIST = fileURLToPath(new URL("../dist/", import.meta.url));
const SITES = ["desk", "supplier-a", "supplier-b", "supplier-c"];

async function pages(site) {
  const entries = await readdir(path.join(DIST, site), { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && (/\.(html|css|js|mjs)$/.test(entry.name) || entry.name === "agent-manifest.json"))
    .map((entry) => path.join(entry.parentPath, entry.name));
}

// Whole-line and block comments load nothing.
const code = (text) => text.replace(/^\s*(\/\/|\*|\/\*).*$/gm, "").replace(/<!--[\s\S]*?-->/g, "");

// Anything in quotes, brackets or backticks that reads like a file address.
const ADDRESSES = [
  /(["'`])([\w.\/-]*?[\w-]\.(?:js|mjs|css|json))(\?v=[0-9a-f]+)?\1/g,
  /(\}\/|url\()([\w.\/-]*?[\w-]\.(?:js|mjs|css|json))(\?v=[0-9a-f]+)?/g,
  /(@import\s+(?:url\()?["']?)([\w.\/-]+\.css)(\?v=[0-9a-f]+)?/g,
];

test("no script, module, style or JSON address in dist is left without the version", async () => {
  const missed = [];
  let stamped = 0;
  for (const site of SITES) {
    const root = path.join(DIST, site);
    for (const file of await pages(site)) {
      const text = code(await readFile(file, "utf8"));
      for (const pattern of ADDRESSES) {
        for (const [, , address, version] of text.matchAll(pattern)) {
          // Only files this site serves. The page check names its files bare
          // and adds the version when it fetches them.
          const local = [path.dirname(file), root].some((dir) => existsSync(path.join(dir, address)));
          if (!local) continue;
          if (version === `?v=${BUILD}`) stamped += 1;
          else missed.push(`${path.relative(DIST, file)}: ${address}${version || ""}`);
        }
      }
      // A name put together in code: "./saved/" + id + ".json".
      for (const [found] of text.matchAll(/["']\.json(?:\?v=[0-9a-f]+)?["']\s*,\s*import\.meta\.url/g)) {
        if (!found.includes(`?v=${BUILD}`)) missed.push(`${path.relative(DIST, file)}: ${found}`);
      }
    }
  }
  // The desk's page check lists its modules without a version, and each
  // module records itself under that name. Neither line loads anything.
  const loads = missed.filter((row) => !/^desk\/(?:index\.html|[\w./-]+\.m?js): [\w./-]+$/.test(row) || !isRecord(row));
  assert.deepEqual(loads, []);
  assert.ok(stamped > 150, `only ${stamped} stamped addresses found`);
});

const isRecord = (row) => recorded.has(row);
const recorded = new Set();
{
  const names = (await readFile(path.join(DIST, "desk", "index.html"), "utf8")).match(/var files = "([^"]+)"/)[1].split(" ");
  for (const name of names) {
    recorded.add(`desk/${name}: ${name}`);
    recorded.add(`desk/index.html: ${name}`);
  }
}

test("the label, the page and every module carry the same version", async () => {
  const html = await readFile(path.join(DIST, "desk", "index.html"), "utf8");
  assert.ok(html.includes(COPY["desk.dash"].versionLabel.text.replace("{v}", BUILD.slice(0, 6))));
  assert.equal(html.includes("%%"), false);
  const files = html.match(/var files = "([^"]+)"/)[1].split(" ");
  for (const name of ["dashboard.js", "shared/copy.mjs", "screens.js", "site.js", "sections.js"]) {
    assert.ok(files.includes(name), name);
  }
  for (const name of files) {
    const source = await readFile(path.join(DIST, "desk", name), "utf8");
    assert.ok(source.startsWith(`;(globalThis.deskBuilds ??= new Map()).set("${name}", "${BUILD}");\n`), name);
  }
});

test("the public bridge and manifest addresses stay as they were", async () => {
  for (const site of SITES) {
    const manifest = JSON.parse(await readFile(path.join(DIST, site, "agent-manifest.json"), "utf8"));
    assert.equal(manifest.actions.bridge, "./bridge/action-bridge.html");
    for (const file of ["bridge/action-bridge.html", "bridge/agent-manifest.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json", "links.json", "agent-mcp.json"]) {
      assert.ok(existsSync(path.join(DIST, site, file)), `${site}/${file}`);
    }
  }
});
