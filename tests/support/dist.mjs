// Import an assembled module by the same address the pages use, so a test and
// the page code it loads share one copy of each module.

import { readFileSync } from "node:fs";

export const BUILD = readFileSync(new URL("../../dist/desk/index.html", import.meta.url), "utf8")
  .match(/<meta name="desk-build" content="([0-9a-f]{12})">/)[1];

export const distImport = (file) => import(new URL(`../../dist/${file}?v=${BUILD}`, import.meta.url).href);
