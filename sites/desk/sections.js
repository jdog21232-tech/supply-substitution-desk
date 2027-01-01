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
export const MIN_FIT = 0.8;

/** Size the three-column dashboard so its bottom edge is inside the window. */
export function fitDashboard() {
  const dash = document.querySelector("#dashboard");
  if (!dash) return;
  dash.classList.remove("is-compact");
  dash.style.zoom = "";
  dash.style.width = "";
  if (!matchMedia("(min-width: 1241px)").matches) return;
  const top = dash.getBoundingClientRect().top + scrollY;
  const room = innerHeight - top - 12;
  if (dash.offsetHeight <= room) return;
  dash.classList.add("is-compact");
  if (dash.offsetHeight <= room) return;
  const width = dash.offsetWidth;
  const scale = Math.max(MIN_FIT, Math.floor((room / dash.offsetHeight) * 1000) / 1000);
  dash.style.width = width + "px";
  dash.style.zoom = String(scale);
}
