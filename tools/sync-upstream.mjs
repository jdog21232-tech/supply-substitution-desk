// Refresh vendor/agentify-website from a clone of cognizant-ai-labs/agentic-web.
//
// Usage:
//   node tools/sync-upstream.mjs <clone folder>
//
// Deletes vendor/agentify-website/, copies runtime/, scripts/ and templates/ from
// skills/agentify-website/, then writes the clone's commit to config/upstream.json.

import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR = path.join(ROOT, "vendor", "agentify-website");
const COPY_DIRS = ["runtime", "scripts", "templates"];

/**
 * Copy the pinned skill folders from an upstream clone into vendor/.
 */
class SyncUpstream {
  /**
   * Parse the clone folder from argv.
   *
   * :param argv: Arguments after the script name.
   * :return: Absolute clone path.
   */
  static parseArgs(argv) {
    if (argv.length !== 1) {
      throw new Error("Usage: node tools/sync-upstream.mjs <clone folder>");
    }
    return path.resolve(argv[0]);
  }

  /**
   * Read HEAD from the clone.
   *
   * :param clone: Clone folder.
   * :return: Full commit hash.
   */
  static commitOf(clone) {
    return execFileSync("git", ["-C", clone, "rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim();
  }

  /**
   * Delete the vendor copy and copy runtime, scripts and templates from the clone.
   *
   * :param clone: Clone folder that contains skills/agentify-website/.
   */
  static async run(clone) {
    const skill = path.join(clone, "skills", "agentify-website");
    for (const dir of COPY_DIRS) {
      const source = path.join(skill, dir);
      if (!existsSync(source)) {
        throw new Error(`Clone is missing ${source}`);
      }
    }
    const commit = SyncUpstream.commitOf(clone);
    await rm(VENDOR, { recursive: true, force: true });
    await mkdir(VENDOR, { recursive: true });
    for (const dir of COPY_DIRS) {
      await cp(path.join(skill, dir), path.join(VENDOR, dir), { recursive: true });
    }
    const upstream = {
      repository: "https://github.com/cognizant-ai-labs/agentic-web",
      commit,
      path: "skills/agentify-website",
      copied: COPY_DIRS,
    };
    await mkdir(path.join(ROOT, "config"), { recursive: true });
    await writeFile(
      path.join(ROOT, "config", "upstream.json"),
      `${JSON.stringify(upstream, null, 2)}\n`,
    );
    console.log(`Synced ${COPY_DIRS.join(", ")} from ${commit}`);
  }
}

const clone = SyncUpstream.parseArgs(process.argv.slice(2));
await SyncUpstream.run(clone);
