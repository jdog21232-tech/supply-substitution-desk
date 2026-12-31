import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COPY, PAGES, SAMPLE_LINE } from "../shared/copy.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXED_SAMPLE_LINE =
  "Sample data. No patient data. This tool compares listed specifications. It does not decide clinical equivalence.";
const EM_DASH = String.fromCharCode(0x2014);
const EN_DASH = String.fromCharCode(0x2013);

// Field names and values from plan section 2.1 (shared/spec-fields.mjs, PR #6).
const CLINICAL_FIELDS = ["category", "latex", "sterility", "singleUse", "material", "grade", "powder", "size"];
const NONCLINICAL_FIELDS = ["color", "eachesPerBox"];
const ALLOWED_VALUES = {
  category: ["exam_glove", "iv_start_kit", "saline_flush", "surgical_mask", "wound_dressing"],
  latex: ["not_made_with_latex", "contains_latex"],
  sterility: ["sterile", "non_sterile"],
  singleUse: ["yes", "no"],
  material: ["nitrile", "vinyl", "chloroprene", "latex", "plastic", "foam"],
  grade: ["medical_exam", "general_purpose"],
  powder: ["powder_free", "powdered"],
};

function isEntry(v) {
  return v && typeof v === "object" && ("screen" in v || "text" in v);
}

function entries() {
  const out = [];
  const walk = (group, prefix, obj) => {
    for (const [key, value] of Object.entries(obj)) {
      const id = prefix ? prefix + "." + key : key;
      if (isEntry(value)) out.push({ group, key: id, entry: value });
      else if (value && typeof value === "object") walk(group, id, value);
      else out.push({ group, key: id, entry: { screen: undefined, text: undefined } });
    }
  };
  for (const [group, strings] of Object.entries(COPY)) walk(group, "", strings);
  return out;
}

test("copy is a frozen object keyed by screen", () => {
  assert.ok(Object.isFrozen(COPY));
  for (const [group, strings] of Object.entries(COPY)) {
    assert.ok(Object.isFrozen(strings), group + " is frozen");
  }
});

test("every string has a non-empty owner screen and text", () => {
  const all = entries();
  assert.ok(all.length > 0);
  for (const { group, key, entry } of all) {
    const where = group + "." + key;
    assert.equal(typeof entry.screen, "string", where + " screen is a string");
    assert.equal(typeof entry.text, "string", where + " text is a string");
    assert.ok(entry.screen.trim().length > 0, where + " screen is not empty");
    assert.ok(entry.text.trim().length > 0, where + " text is not empty");
    assert.equal(entry.screen, group, where + " owner screen matches its group");
    assert.ok(Object.isFrozen(entry), where + " entry is frozen");
  }
});

test("no string contains an em dash or en dash", () => {
  for (const { group, key, entry } of entries()) {
    assert.ok(!entry.text.includes(EM_DASH), group + "." + key + " has an em dash");
    assert.ok(!entry.text.includes(EN_DASH), group + "." + key + " has an en dash");
  }
});

test("sample line constant is the fixed line", () => {
  assert.equal(SAMPLE_LINE, FIXED_SAMPLE_LINE);
});

test("every page has its own entry with the fixed sample line", () => {
  for (const page of ["desk.common", "supplier.a", "supplier.b", "supplier.c", "supplier.holdWindow"]) {
    assert.ok(PAGES.includes(page), page + " is listed in PAGES");
  }
  for (const page of PAGES) {
    const section = COPY[page];
    assert.ok(section, page + " section exists");
    assert.ok(section.sampleLine, page + " has a sampleLine entry");
    assert.equal(section.sampleLine.screen, page, page + " sampleLine owner");
    assert.equal(section.sampleLine.text, FIXED_SAMPLE_LINE, page + " sample line text");
  }
});

test("clinical wording appears only inside the fixed sample line", () => {
  const word = new RegExp("\\b" + "equival" + "(ent|ence)\\b", "i");
  for (const { group, key, entry } of entries()) {
    const stripped = entry.text.split(FIXED_SAMPLE_LINE).join("");
    assert.ok(!word.test(stripped), group + "." + key + " uses a banned clinical word");
  }
});

test("spec field and value labels use the spec-fields.mjs names as keys", async () => {
  const reasons = COPY["desk.reasons"];
  assert.deepEqual(
    Object.keys(reasons.fields).sort(),
    [...CLINICAL_FIELDS, ...NONCLINICAL_FIELDS, "contents", "preservative", "level", "fastener", "fluidResistant", "adhesiveBorder"].sort(),
  );
  for (const [field, values] of Object.entries(ALLOWED_VALUES)) {
    assert.deepEqual(Object.keys(reasons.values[field]).sort(), [...values].sort(), field);
  }
  assert.ok(reasons.values.not_stated, "not_stated label exists");

  const specPath = path.join(ROOT, "shared", "spec-fields.mjs");
  if (existsSync(specPath)) {
    const spec = await import(specPath);
    assert.deepEqual(
      Object.keys(reasons.fields).sort(),
      [...spec.CLINICAL_FIELDS, ...spec.NONCLINICAL_FIELDS, "contents", "preservative", "level", "fastener", "fluidResistant", "adhesiveBorder"].sort(),
    );
    for (const [field, values] of Object.entries(spec.ALLOWED_VALUES)) {
      if (field === "size") continue;
      assert.deepEqual(Object.keys(reasons.values[field]).sort(), [...values].sort(), field);
    }
    assert.equal(spec.SAMPLE_LINE, SAMPLE_LINE, "sample line matches spec-fields.mjs");
  }
});

test("demo facts from the plan are present word for word", () => {
  const texts = entries().map((x) => x.entry.text);
  for (const fixed of [
    "Cheapest. Arrives first. 20 cases ready. Blocked: contains latex.",
    "4 days left. Restock on day 12.",
    "A alone: day 9. C alone: day 10. Together: day 15.",
    "3 days",
    "Exam glove: nitrile, no latex, non-sterile, single use, size M, powder-free, medical exam grade. Specs only, no quantity.",
    "Send to clinical review.",
    "Meets all listed specs",
  ]) {
    assert.ok(texts.includes(fixed), "missing fixed string: " + fixed);
  }
});

test("supplier pages have the five assistant status strings", () => {
  const common = COPY["supplier.common"];
  for (const key of ["assistantNeedsKey", "assistantConnected", "assistantLoadFailed", "assistantConnecting", "assistantDataNotice"]) {
    const entry = common[key];
    assert.ok(entry, "supplier.common." + key + " exists");
    assert.deepEqual(Object.keys(entry).sort(), ["screen", "text"]);
    assert.equal(entry.screen, "supplier.common");
    assert.ok(typeof entry.text === "string" && entry.text.trim().length > 0);
    assert.ok(Object.isFrozen(entry));
  }
  assert.ok(common.assistantNeedsKey.text.includes("AI model settings"));
  assert.match(common.assistantDataNotice.text, /AI provider/);
  assert.doesNotMatch(common.assistantDataNotice.text, /LLM/);
});

test("desk Ask the desk optional note is the approved string", () => {
  assert.deepEqual(COPY["desk.assistant"].optionalNote, {
    screen: "desk.assistant",
    text: "Optional. The desk, walkthrough and plan all work without a key. Add your own AI provider key only if you want to chat with the desk.",
  });
  assert.doesNotMatch(COPY["desk.assistant"].optionalNote.text, /missing copy/);
});

test("desk has the consent screen heading and the size L first-screen heading", () => {
  assert.deepEqual(COPY["desk.consent"].heading, { screen: "desk.consent", text: "Before we contact suppliers" });
  assert.deepEqual(COPY["desk.block"].headingL, { screen: "desk.block", text: "Exam gloves, size L" });
  assert.deepEqual(COPY["desk.block"].heading, { screen: "desk.block", text: "Exam gloves, size M" });
  assert.ok(Object.isFrozen(COPY["desk.consent"].heading));
  assert.ok(Object.isFrozen(COPY["desk.block"].headingL));

  // The placeholder key expected by #consent-heading in sites/desk/index.html.
  const placeholderKeys = { "consent screen heading": ["desk.consent", "heading"] };
  const html = readFileSync(path.join(ROOT, "sites", "desk", "index.html"), "utf8");
  const element = html.match(/<h2 id="consent-heading">([^<]*)<\/h2>/);
  assert.ok(element, "consent heading element exists");
  const placeholder = element[1].match(/^\[missing copy: (.+)\]$/);
  const labels = ["consent screen heading"];
  if (placeholder && !labels.includes(placeholder[1])) labels.push(placeholder[1]);
  for (const label of labels) {
    assert.ok(Object.hasOwn(placeholderKeys, label), "no copy key for " + label);
    const [screen, key] = placeholderKeys[label];
    const entry = COPY[screen]?.[key];
    assert.ok(entry && entry.text.trim().length > 0, label + " resolves");
    assert.doesNotMatch(entry.text, /missing copy/);
  }
});
