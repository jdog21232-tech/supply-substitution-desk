;(globalThis.deskBuilds ??= new Map()).set("build-check.js", "456258d3884e");
// The page check in index.html covers a new page with old files. This covers
// new files on an older page: the versions differ, so say so. In the sources
// no module records a version and this does nothing.

import { COPY } from "./shared/copy.mjs?v=456258d3884e";

const mine = globalThis.deskBuilds?.get("build-check.js");
const page = globalThis.document?.querySelector('meta[name="desk-build"]')?.content;

if (mine && globalThis.document && page !== mine && !document.querySelector("#stale")) {
  const box = document.createElement("div");
  box.id = "stale";
  box.className = "stale";
  box.setAttribute("role", "alert");
  box.style.cssText = "position:fixed;top:10px;left:10px;right:10px;z-index:99;padding:12px 16px;border:2px solid;border-radius:16px;background:Canvas;color:CanvasText";
  const text = document.createElement("p");
  text.textContent = COPY["desk.dash"].stale.text;
  const reload = document.createElement("button");
  reload.type = "button";
  reload.textContent = COPY["desk.dash"].staleReload.text;
  reload.addEventListener("click", () => {
    const next = new URL(location.href);
    next.searchParams.set("fresh", Date.now());
    fetch(location.href, { cache: "reload" }).catch(() => {}).then(() => location.replace(next.href));
  });
  box.append(text, reload);
  document.body.append(box);
}
