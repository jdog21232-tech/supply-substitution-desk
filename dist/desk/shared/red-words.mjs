;(globalThis.deskBuilds ??= new Map()).set("shared/red-words.mjs", "949949f71eee");
// Shows the words "latex" and "critical" in the status red wherever they
// appear. Uses the CSS Custom Highlight API, so no text or markup changes.
// A browser without it shows the words in the normal text color.

const WORDS = /\b(latex|critical)\b/gi;
// Filled chips keep their own text color, except on the black blocked chip,
// which needs the lighter red.
const SKIP = "script, style, select, .state-critical, .cta";
const DARK = ".chip-blocked, .card-blocked";

export function paintRedWords(root = document.body) {
  if (!globalThis.CSS?.highlights || typeof Highlight === "undefined") return 0;
  const plain = [];
  const onDark = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!parent || parent.closest(SKIP)) continue;
    for (const match of node.data.matchAll(WORDS)) {
      const range = new Range();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      (parent.closest(DARK) ? onDark : plain).push(range);
    }
  }
  CSS.highlights.set("red-word", new Highlight(...plain));
  CSS.highlights.set("red-word-on-dark", new Highlight(...onDark));
  return plain.length + onDark.length;
}

export function watchRedWords() {
  let waiting = false;
  const paint = () => {
    waiting = false;
    paintRedWords();
  };
  new MutationObserver(() => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(paint);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  paint();
}
