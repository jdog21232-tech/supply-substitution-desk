;(globalThis.deskBuilds ??= new Map()).set("sections.js", "b68ae5242c58");
// The groups under the dashboard, and the dashboard fit. A group is a native
// <details>, so opening and closing needs no script. This file only opens the
// right group when something links into it, and keeps an opened group in view.

const scrollMode = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/** Open the group that holds an element, then scroll to the element. */
export function reveal(target) {
  const element = typeof target === "string" ? document.querySelector(target) : target;
  if (!element) return;
  const group = element.closest("details.group");
  if (group) group.open = true;
  if (element.matches("details")) element.open = true;
  element.scrollIntoView({ behavior: scrollMode() });
}

export function startSections() {
  const groups = [...document.querySelectorAll("details.group")];
  for (const group of groups) {
    group.addEventListener("toggle", () => {
      if (!group.open) return;
      // One open group keeps the page short, also where the browser does not
      // know the details name attribute.
      for (const other of groups) if (other !== group && group.getAttribute("name")) other.open = false;
    });
    // A click that opens a group low in the window brings its content up.
    group.querySelector(":scope > summary").addEventListener("click", () => {
      setTimeout(() => {
        const top = group.getBoundingClientRect().top;
        if (group.open && (top < 0 || top > innerHeight * 0.4)) group.scrollIntoView({ behavior: scrollMode() });
      }, 30);
    });
  }
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    const group = link && link.hash.length > 1 && document.querySelector(link.hash)?.closest("details.group");
    if (group) group.open = true;
  });
  if (location.hash.length > 1) {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.closest("details.group")) reveal(target);
  }
}

// Smallest scale the dashboard may shrink to. Under this the text is too small
// to read, so a very short window scrolls instead.
export const MIN_FIT = 0.78;
// Largest scale, so a tall window is filled without stretching the cards much.
export const MAX_FIT = 1.1;

// Height of the closed section tiles and the page end, kept from the last time
// every section was closed, so opening one does not resize the dashboard.
let below = 0;

/** Make the room drawing as tall as the taller card column, so it never sets the height. */
function fitRoom(dash) {
  const tall = (name) => dash.querySelector(name).offsetHeight;
  dash.style.removeProperty("--room");
  const cards = Math.max(tall(".dash-left"), tall(".dash-right"));
  // AGENT CHOICE: the drawing may shrink further now that the day control sits
  // above it, so the window still fits with no scroll.
  for (let share = 86; share >= 40 && tall(".dash-room") > cards; share -= 2) dash.style.setProperty("--room", share + "%");
}

/** Size the three-column dashboard so it, the closed tiles and the page end all fit in the window. */
export function fitDashboard() {
  const dash = document.querySelector("#dashboard");
  if (!dash) return;
  const closed = !document.querySelector("details.group[open], .walkthrough-bar:not([hidden])");
  dash.classList.remove("is-compact", "is-tight");
  dash.style.removeProperty("--room");
  dash.style.zoom = "";
  dash.style.width = "";
  dash.style.removeProperty("--z");
  if (!matchMedia("(min-width: 1241px)").matches) return;
  if (closed || !below) {
    const end = document.querySelector(".page-end");
    below = closed ? Math.ceil(document.documentElement.getBoundingClientRect().height - dash.getBoundingClientRect().bottom - scrollY) : 130;
    if (!end) below = 12;
  }
  const top = dash.getBoundingClientRect().top + scrollY;
  const room = innerHeight - top - below;
  if (dash.offsetHeight <= room) return;
  for (const step of ["is-compact", "is-tight"]) {
    dash.classList.add(step);
    fitRoom(dash);
    if (dash.offsetHeight <= room) break;
  }
  // Scale it to the room that is left. The width stays, so it lines up with the tiles.
  const width = dash.getBoundingClientRect().width;
  let scale = 1;
  for (let turn = 0; turn < 5; turn += 1) {
    const height = dash.getBoundingClientRect().height;
    if (height <= room && height > room - 12) break;
    const next = Math.min(MAX_FIT, Math.max(MIN_FIT, Math.floor(scale * (room / height) * 1000) / 1000));
    if (next === scale || (height <= room && turn === 4)) break;
    scale = next;
    dash.style.zoom = String(scale);
    dash.style.setProperty("--z", String(scale));
    dash.style.width = width / scale + "px";
    fitRoom(dash);
  }
  dash.dispatchEvent(new CustomEvent("desk-fit"));
}
