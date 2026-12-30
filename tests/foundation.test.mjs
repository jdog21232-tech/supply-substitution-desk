import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function walkFiles(folder) {
  const files = [];
  const entries = await readdir(folder, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      files.push(...await walkFiles(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

test("origins.json holds the four planned https URLs", async () => {
  const origins = JSON.parse(await readFile(path.join(ROOT, "config", "origins.json"), "utf8"));
  assert.equal(origins.desk, "https://supply-substitution-desk.onrender.com");
  assert.equal(origins.supplierA, "https://sample-supplier-a.onrender.com");
  assert.equal(origins.supplierB, "https://sample-supplier-b.onrender.com");
  assert.equal(origins.supplierC, "https://sample-supplier-c.onrender.com");
});

test("vendored runtime has 39 files", async () => {
  const files = await walkFiles(path.join(ROOT, "vendor", "agentify-website", "runtime"));
  assert.equal(files.length, 39);
});

test("assemble writes four sites and build_network --check passes", () => {
  execFileSync(process.execPath, [path.join(ROOT, "tools", "assemble.mjs")], {
    cwd: ROOT,
    stdio: "pipe",
  });
  const sites = [
    ["dist/desk", "supply_desk"],
    ["dist/supplier-a", "supplier_a"],
    ["dist/supplier-b", "supplier_b"],
    ["dist/supplier-c", "supplier_c"],
  ];
  const builder = path.join(ROOT, "vendor", "agentify-website", "scripts", "build_network.mjs");
  for (const [folder, network] of sites) {
    execFileSync(
      process.execPath,
      [
        builder,
        path.join(ROOT, folder, `${network}.hocon`),
        "--manifest",
        path.join(ROOT, folder, "agent-manifest.json"),
        "--check",
      ],
      { cwd: ROOT, stdio: "pipe" },
    );
  }
});
