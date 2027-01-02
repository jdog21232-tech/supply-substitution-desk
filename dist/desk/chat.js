;(globalThis.deskBuilds ??= new Map()).set("chat.js", "b68ae5242c58");
// The Assistant section around the vendored chat runtime: a welcome part that
// gives way to the messages, suggested requests, and one place to reach
// settings, new chat and the developer view. Nothing here sends anything.

import { COPY } from "./shared/copy.mjs?v=b68ae5242c58";
import { DeskScreens } from "./screens.js?v=b68ae5242c58";
import { icon } from "./dashboard.js?v=b68ae5242c58";

const say = (key, values = {}) => COPY["desk.chat"][key].text.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
const PROMPTS = ["promptQuotes", "promptCompare", "promptWhy"];

export function mountChat({ needsKey }) {
  const app = document.querySelector("#agent-app");
  const at = (selector) => app.querySelector(selector);
  const msgs = at("#ns-msgs");
  const input = at("#ns-input");
  const nodes = at("#ns-anodes");
  const badge = at(".ns-llmbadge");
  const status = document.querySelector("#assistant-status");

  at("#chat-welcome-heading").textContent = say("welcome");
  at("#chat-prompts-label").textContent = say("promptsLabel");
  at("#chat-more-summary").textContent = say("more");
  input.setAttribute("aria-label", say("inputLabel"));
  input.setAttribute("placeholder", say("inputPlaceholder"));
  status.textContent = say(needsKey ? "startNoKey" : "startReady");

  // The runtime keeps its listeners when its own controls move.
  const gear = at("#chat-gear");
  gear.setAttribute("aria-label", say("settingsGear"));
  gear.title = say("settingsGear");
  at(".ns-inputbar").insertBefore(gear, at("#ns-send"));
  at("#chat-more-tools").append(at("#ns-newchat"), at("#ns-devtoggle"));
  const actions = at(".ns-action-status");
  if (actions) at("#chat-more-body").append(actions);

  const openSettings = () => {
    const settings = at(".ns-settings");
    settings.open = true;
    settings.scrollIntoView({ block: "nearest" });
    (settings.querySelector("#ns-key") || settings.querySelector("summary")).focus({ preventScroll: true });
  };
  const open = at("#chat-open-settings");
  open.textContent = say("openSettings");
  open.addEventListener("click", openSettings);
  gear.addEventListener("click", openSettings);

  // The suggestions name the item that is picked at the moment.
  const promptText = (key) => say(key, { item: DeskScreens.productName || say("itemFallback") });
  const cards = PROMPTS.map((key) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "chat-prompt";
    card.addEventListener("click", () => {
      input.value = promptText(key);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    });
    at("#chat-prompts").append(card);
    return [key, card];
  });
  const refresh = () => {
    for (const [key, card] of cards) {
      const text = promptText(key);
      if (card.textContent !== text) card.textContent = text;
    }
  };
  refresh();
  // After any click or change, the picked item may be a different one.
  for (const type of ["click", "change"]) document.addEventListener(type, () => setTimeout(refresh));
  document.querySelector("#group-assistant").addEventListener("toggle", refresh);

  // One short badge in the desk's words. The runtime keeps its detail as the title.
  const label = () => {
    const kind = ["pending", "real", "error"].find((name) => badge.classList.contains(name));
    if (!kind) return;
    const key = needsKey ? "keyNeeded" : { pending: "keyAdded", real: "keyConnected", error: "keyProblem" }[kind];
    if (badge.textContent !== say(key)) badge.textContent = say(key);
  };
  label();
  new MutationObserver(label).observe(badge, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["class"] });

  // The agent chips: the desk's short name, reachable by keyboard, and a true count.
  const chips = () => {
    const all = [...nodes.children];
    at("#chat-agents-label").textContent = say("agents", { n: all.length });
    const own = all[0]?.querySelector(".ns-aname");
    if (own) own.textContent = say("deskName");
    for (const [index, chip] of all.entries()) {
      // The desk's own line icons in place of the runtime's emoji.
      const mark = chip.querySelector(".ns-aicon");
      if (mark && !mark.querySelector("svg")) {
        mark.setAttribute("aria-hidden", "true");
        mark.innerHTML = icon(index ? "box" : "home");
      }
      chip.tabIndex = 0;
      chip.setAttribute("role", "button");
    }
  };
  chips();
  new MutationObserver(chips).observe(nodes, { childList: true });
  nodes.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target.classList.contains("ns-anode")) {
      event.preventDefault();
      event.target.click();
      at(".ns-modal-close")?.focus();
    }
  });
  app.addEventListener("keydown", (event) => {
    const modal = at("#ns-modal");
    if (event.key === "Escape" && !modal.hidden) modal.hidden = true;
  });

  // The welcome part stays until there is a message from the visitor, or, with
  // a key, any message after the greeting. Without a key the runtime only warns
  // and opens the settings, so the welcome part stays.
  const state = () => {
    const chatting = Boolean(msgs.querySelector(".ns-msg.user")) || (!needsKey && msgs.children.length > 1);
    app.classList.toggle("is-chatting", chatting);
  };
  state();
  new MutationObserver(state).observe(msgs, { childList: true });
  app.classList.add("is-ready");
}
