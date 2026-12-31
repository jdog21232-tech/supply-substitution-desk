// In-page dialog for a Low or Critical bar. Native dialog, focus returns on close.

export function whyLines({ valueText, targetText, ruleText, barText, nextText }) {
  return [valueText, ruleText, barText, nextText].filter(Boolean);
}

export function bindWhyDialog(root, dialog, getNext = () => "", getExtra = () => null) {
  if (!root || !dialog || dialog.dataset.bound === "1") return;
  dialog.dataset.bound = "1";
  let opener = null;
  const title = dialog.querySelector("[data-why-title]");
  const body = dialog.querySelector("[data-why-body]");
  const close = dialog.querySelector("[data-why-close]");

  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-why]");
    if (!button || !root.contains(button)) return;
    opener = button;
    const nextText = getNext() || button.dataset.next || "";
    const statusLine = button.dataset.statusLine || "";
    const lines = statusLine
      ? [statusLine, nextText].filter(Boolean)
      : whyLines({
        valueText: button.dataset.value || "",
        targetText: button.dataset.target || "",
        ruleText: button.dataset.rule || "",
        barText: button.dataset.bar || "",
        nextText,
      });
    if (title) title.textContent = dialog.dataset.title || "";
    if (body) {
      body.replaceChildren(...lines.map((line, index) => {
        const p = document.createElement("p");
        p.className = "why-label";
        if (index === 0 && statusLine) {
          const chip = document.createElement("span");
          chip.className = button.dataset.status === "low" ? "chip chip-diff" : "chip chip-blocked";
          chip.textContent = button.dataset.statusWord || "";
          p.append(chip, document.createTextNode(" " + line));
        } else {
          p.textContent = line;
        }
        return p;
      }));
      const extra = getExtra();
      if (extra) body.append(extra);
    }
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    dialog.scrollTop = 0;
    if (body) body.scrollTop = 0;
    close?.focus();
  });

  close?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (opener) opener.focus();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    dialog.close();
  });
}
