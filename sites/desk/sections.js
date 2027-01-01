// Collapsible sections, and the dashboard fit. Every section starts closed;
// the dashboard is not a section, so it is always open.

const sections = () => [...document.querySelectorAll("#sections > .screen")];

function sync(section) {
  const heading = section.querySelector(":scope > h2");
  if (!heading) return;
  let button = heading.querySelector(":scope > .fold");
  if (!button) {
    button = document.createElement("button");
    button.type = "button";
    button.className = "fold";
    button.append(...heading.childNodes);
    heading.append(button);
  }
  const open = !section.classList.contains("is-folded");
  if (button.getAttribute("aria-expanded") !== String(open)) button.setAttribute("aria-expanded", String(open));
}

export function setSection(section, open) {
  section.classList.toggle("is-folded", !open);
  sync(section);
  if (!open) return;
  // One section at a time keeps the page short.
  for (const other of sections()) {
    if (other !== section && !other.classList.contains("is-folded")) setSection(other, false);
  }
}

/** Open the section that holds an element, then scroll to it. */
export function reveal(target) {
  const element = typeof target === "string" ? document.querySelector(target) : target;
  if (!element) return;
  const section = element.closest("#sections > .screen");
  if (section) setSection(section, true);
  element.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

export function startSections() {
  for (const section of sections()) {
    setSection(section, false);
    // The screens redraw their own markup, heading included.
    new MutationObserver(() => sync(section)).observe(section, { childList: true, subtree: true });
  }
  document.addEventListener("click", (event) => {
    const fold = event.target.closest(".fold");
    if (fold) {
      const section = fold.closest(".screen");
      const opening = section.classList.contains("is-folded");
      setSection(section, opening);
      // Closing another section can move this one out of view.
      const top = section.getBoundingClientRect().top;
      if (opening && (top < 0 || top > innerHeight * 0.75)) reveal(section);
      return;
    }
    const link = event.target.closest('a[href^="#"]');
    const section = link && link.hash.length > 1 && document.querySelector(link.hash)?.closest("#sections > .screen");
    if (section) setSection(section, true);
  });
  if (location.hash.length > 1) {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.closest("#sections > .screen")) reveal(target);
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
