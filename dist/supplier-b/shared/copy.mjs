// Site copy for the Hospital Supply Substitution Desk and the three sample supplier sites.
// T05: labels, reasons, card text, status lines, buttons, empty and error states.
// Pure ES module with no imports. Every entry is { screen, text }.
// Placeholders in braces, such as {supplier}, are filled in by the page code.
// Strings marked fixed in the build plan are used word for word.

// Fixed sample line (build plan section 5). Shown on every screen, supplier page and hold window.
export const SAMPLE_LINE =
  "Sample data. No patient data. This tool compares listed specifications. It does not decide clinical equivalence.";

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

const e = (screen, text) => ({ screen, text });

export const COPY = deepFreeze({
  // ---------- Desk: shared across desk screens ----------
  "desk.common": {
    sampleLine: e("desk.common", SAMPLE_LINE),
    siteTitle: e("desk.common", "Hospital Supply Substitution Desk"),
    brand: e("desk.common", "JustGreen Technology"),
    supplierA: e("desk.common", "Supplier A"),
    supplierB: e("desk.common", "Supplier B"),
    supplierC: e("desk.common", "Supplier C"),
    supplierLinkA: e("desk.common", "Sample Supplier A"),
    supplierLinkB: e("desk.common", "Sample Supplier B"),
    supplierLinkC: e("desk.common", "Sample Supplier C"),
    skipToContent: e("desk.common", "Skip to main content"),
    themeToggle: e("desk.common", "Switch light or dark theme"),
  },

  // ---------- Screen 1: first screen, the block ----------
  "desk.block": {
    heading: e("desk.block", "Exam gloves, size M"),
    headingL: e("desk.block", "Exam gloves, size L"),
    blockedCardItem: e("desk.block", "B-101"),
    blockedCardSupplier: e("desk.block", "Supplier B"),
    blockedCard: e("desk.block", "Cheapest. Arrives first. 20 cases ready. Blocked: contains latex."),
    regularItemLabel: e("desk.block", "Regular item"),
    regularItem: e("desk.block", "Blue nitrile, not made with latex, non-sterile, single use, powder-free, medical exam, box of 100, 10 boxes per case"),
    daysLeft: e("desk.block", "4 days left. Restock on day 12."),
    daysLeftL: e("desk.block", "4 days left. Restock on day 10."),
    walkthroughButton: e("desk.block", "Walk through it (no key)"),
    askSuppliersButton: e("desk.block", "Ask suppliers"),
    savedExample: e("desk.block", "Saved example from sample data. No supplier has been contacted yet."),
  },

  // ---------- Screen 2: shortage ----------
  "desk.shortage": {
    heading: e("desk.shortage", "Shortage"),
    sizeM: e("desk.shortage", "Size M"),
    sizeL: e("desk.shortage", "Size L"),
    onHand: e("desk.shortage", "On hand"),
    dailyUse: e("desk.shortage", "Daily use"),
    restockDay: e("desk.shortage", "Restock day"),
    safetyMargin: e("desk.shortage", "Safety margin"),
    safetyMarginValue: e("desk.shortage", "3 days"),
    daysLeft: e("desk.shortage", "Days left"),
    runOutDay: e("desk.shortage", "Run-out day"),
    targetDay: e("desk.shortage", "Target day"),
    usualPrice: e("desk.shortage", "Usual price"),
    unitEaches: e("desk.shortage", "eaches"),
    staysHere: e("desk.shortage", "These numbers stay on this page."),
    dailyUseError: e("desk.shortage", "Daily use must be more than 0"),
  },

  // ---------- Bar labels ----------
  "desk.bars": {
    daysLeftValue: e("desk.bars", "{n} days left"),
    daysLeftValueOne: e("desk.bars", "1 day left"),
    restockDayValue: e("desk.bars", "Restock day {day}"),
    statusOk: e("desk.bars", "OK"),
    statusLow: e("desk.bars", "Low"),
    statusCritical: e("desk.bars", "Critical"),
    ariaLabel: e("desk.bars", "{value}. {status}"),
    whyCritical: e("desk.bars", "Why critical?"),
    whyLow: e("desk.bars", "Why low?"),
    dialogTitle: e("desk.bars", "Why this bar needs attention"),
    dialogClose: e("desk.bars", "Close"),
    valueVsTarget: e("desk.bars", "{value}. Target: covered through day {day}."),
    ruleDays: e("desk.bars", "3 days left or fewer is Critical."),
    ruleCritical: e("desk.bars", "Covering less than 40% of the target is Critical."),
    ruleLow: e("desk.bars", "Covering less than 70% of the target is Low."),
    triggeredBy: e("desk.bars", "This bar: {bar}."),
    nextPlan: e("desk.bars", "Suggested next step: {plan}"),
    seePlan: e("desk.bars", "See the plan for the suggested next step."),
  },

  "desk.scenarios": {
    pickerLabel: e("desk.scenarios", "Sample scenario"),
    sampleNote: e("desk.scenarios", "Sample data. Switching a scenario reruns the desk."),
    gloves: e("desk.scenarios", "Exam gloves, size M"),
    ivStartKit: e("desk.scenarios", "IV start kits"),
    salineFlush: e("desk.scenarios", "Saline flush syringes"),
    surgicalMask: e("desk.scenarios", "Surgical masks"),
    woundDressing: e("desk.scenarios", "Wound dressings"),
    ivHeading: e("desk.scenarios", "IV start kits"),
    salineHeading: e("desk.scenarios", "Saline flush syringes"),
    maskHeading: e("desk.scenarios", "Surgical masks"),
    woundHeading: e("desk.scenarios", "Wound dressings"),
    ivRegular: e("desk.scenarios", "IV start kit, sterile, latex-free, single use, contents tourniquet, dressing, gauze"),
    salineRegular: e("desk.scenarios", "Saline flush syringe, 10 ml, sterile, latex-free, single use, preservative-free"),
    maskRegular: e("desk.scenarios", "Surgical mask, level 1, ear loops, fluid resistant, latex-free"),
    woundRegular: e("desk.scenarios", "Foam wound dressing, 10 cm, sterile, adhesive border, latex-free"),
    ivBlocked: e("desk.scenarios", "Sample Supplier B lists a kit that contains latex. The spec check blocks it."),
    salineBlocked: e("desk.scenarios", "Sample Supplier B lists a syringe that is not sterile. The spec check blocks it."),
    maskBlocked: e("desk.scenarios", "Sample Supplier B lists a mask that does not say whether it contains latex. The spec check blocks it."),
    woundBlocked: e("desk.scenarios", "Sample Supplier B lists a dressing that is not sterile. The spec check blocks it."),
    daysLeftLine: e("desk.scenarios", "{n} days left. Restock on day {day}."),
    daysLeftLineOne: e("desk.scenarios", "1 day left. Restock on day {day}."),
    samplePrice: e("desk.scenarios", "Sample price"),
  },

  // ---------- Screen 3: consent cards ----------
  "desk.consent": {
    heading: e("desk.consent", "Before we contact suppliers"),
    requestText: e("desk.consent", "Exam glove: nitrile, no latex, non-sterile, single use, size M, powder-free, medical exam grade. Specs only, no quantity."),
    quoteTitle: e("desk.consent", "Contact {supplier} on your behalf?"),
    quoteTitleA: e("desk.consent", "Contact Supplier A on your behalf?"),
    allowButton: e("desk.consent", "Allow"),
    declineButton: e("desk.consent", "Decline"),
    heldBackTitle: e("desk.consent", "Request held back"),
    heldBack: e("desk.consent", "Request held back. The text did not match the approved spec request, so nothing was sent."),
    holdCard: e("desk.consent", "Open {supplier} to hold {cases} cases of {item}? This sends the item and the hold quantity."),
    holdCardA: e("desk.consent", "Open Supplier A to hold 5 cases of A-101? This sends the item and the hold quantity."),
    openSupplierButton: e("desk.consent", "Open {supplier}"),
    openSupplierAButton: e("desk.consent", "Open Supplier A"),
    cancelButton: e("desk.consent", "Cancel"),
    declined: e("desk.consent", "Not asked"),
    popupBlocked: e("desk.consent", "Pop-up blocked. The supplier window did not open, so the hold was not confirmed."),
  },

  // ---------- Screen 4: results ----------
  "desk.results": {
    heading: e("desk.results", "Results"),
    rankedHeading: e("desk.results", "Ranked items"),
    blockedHeading: e("desk.results", "Blocked items"),
    meetsAllListedSpecs: e("desk.results", "Meets all listed specs"),
    nonclinicalDifferences: e("desk.results", "Nonclinical differences"),
    blocked: e("desk.results", "Blocked"),
    blockedContainsLatex: e("desk.results", "Blocked: contains latex"),
    blockedLatexNotStated: e("desk.results", "Blocked: latex not stated"),
    blockedPowderNotStated: e("desk.results", "Blocked: powder not stated"),
    arrivesTooLate: e("desk.results", "Meets specs, arrives too late"),
    sendToClinicalReview: e("desk.results", "Send to clinical review."),
    colItem: e("desk.results", "Item"),
    colSupplier: e("desk.results", "Supplier"),
    colResult: e("desk.results", "Result"),
    colFieldsCompared: e("desk.results", "Fields compared"),
    colArrival: e("desk.results", "Arrival"),
    colCases: e("desk.results", "Cases"),
    colEaches: e("desk.results", "Eaches"),
    colCostPerEach: e("desk.results", "Cost per each"),
    colDaysAdded: e("desk.results", "Days added"),
    colQuotedAt: e("desk.results", "Time of quote"),
    arrivesDay: e("desk.results", "Arrives day {day}"),
    notAsked: e("desk.results", "Not asked"),
    unreachable: e("desk.results", "Could not reach {supplier}."),
    badQuote: e("desk.results", "Could not read this quote"),
    emptyRanked: e("desk.results", "No item passed the spec check."),
    emptyBlocked: e("desk.results", "No blocked items."),
    seePlan: e("desk.results", "See the plan"),
  },

  // ---------- Reasons (gate), shown on results, plan and receipt ----------
  // Field label keys are the exact field names in shared/spec-fields.mjs.
  "desk.reasons": {
    fields: {
      category: e("desk.reasons", "Category"),
      latex: e("desk.reasons", "Latex"),
      sterility: e("desk.reasons", "Sterility"),
      singleUse: e("desk.reasons", "Single use"),
      material: e("desk.reasons", "Material"),
      grade: e("desk.reasons", "Grade"),
      powder: e("desk.reasons", "Powder"),
      size: e("desk.reasons", "Size"),
      contents: e("desk.reasons", "Contents"),
      preservative: e("desk.reasons", "Preservative"),
      level: e("desk.reasons", "Level"),
      fastener: e("desk.reasons", "Fastener"),
      fluidResistant: e("desk.reasons", "Fluid resistant"),
      adhesiveBorder: e("desk.reasons", "Adhesive border"),
      color: e("desk.reasons", "Color"),
      eachesPerBox: e("desk.reasons", "Eaches per box"),
    },
    // Value label keys are the exact allowed values in shared/spec-fields.mjs.
    values: {
      category: {
        exam_glove: e("desk.reasons", "exam glove"),
        iv_start_kit: e("desk.reasons", "IV start kit"),
        saline_flush: e("desk.reasons", "saline flush syringe"),
        surgical_mask: e("desk.reasons", "surgical mask"),
        wound_dressing: e("desk.reasons", "wound dressing"),
      },
      latex: {
        not_made_with_latex: e("desk.reasons", "not made with latex"),
        contains_latex: e("desk.reasons", "contains latex"),
      },
      sterility: {
        sterile: e("desk.reasons", "sterile"),
        non_sterile: e("desk.reasons", "non-sterile"),
      },
      singleUse: {
        yes: e("desk.reasons", "yes"),
        no: e("desk.reasons", "no"),
      },
      material: {
        nitrile: e("desk.reasons", "nitrile"),
        vinyl: e("desk.reasons", "vinyl"),
        chloroprene: e("desk.reasons", "chloroprene"),
        latex: e("desk.reasons", "latex"),
        plastic: e("desk.reasons", "plastic"),
        foam: e("desk.reasons", "foam"),
      },
      grade: {
        medical_exam: e("desk.reasons", "medical exam grade"),
        general_purpose: e("desk.reasons", "general purpose"),
      },
      powder: {
        powder_free: e("desk.reasons", "powder-free"),
        powdered: e("desk.reasons", "powdered"),
      },
      size: {
        std: e("desk.reasons", "standard"),
        "10_ml": e("desk.reasons", "10 ml"),
        "10_cm": e("desk.reasons", "10 cm"),
      },
      contents: {
        tourniquet_dressing_gauze: e("desk.reasons", "tourniquet, dressing, gauze"),
      },
      preservative: {
        preservative_free: e("desk.reasons", "preservative-free"),
        with_preservative: e("desk.reasons", "with preservative"),
      },
      level: {
        level_1: e("desk.reasons", "level 1"),
        level_2: e("desk.reasons", "level 2"),
        level_3: e("desk.reasons", "level 3"),
      },
      fastener: {
        ear_loops: e("desk.reasons", "ear loops"),
        ties: e("desk.reasons", "ties"),
      },
      fluidResistant: {
        yes: e("desk.reasons", "yes"),
        no: e("desk.reasons", "no"),
      },
      adhesiveBorder: {
        yes: e("desk.reasons", "yes"),
        no: e("desk.reasons", "no"),
      },
      not_stated: e("desk.reasons", "not stated"),
    },
    packSize: e("desk.reasons", "Pack size"),
    notStated: e("desk.reasons", "{field}: not stated"),
    latexNotStated: e("desk.reasons", "Latex: not stated"),
    powderNotStated: e("desk.reasons", "Powder: not stated"),
    packSizeNotStated: e("desk.reasons", "Pack size not stated."),
    different: e("desk.reasons", "{field}: {listed}, requested {requested}"),
    containsLatex: e("desk.reasons", "Latex: contains latex"),
    nonclinicalDifferent: e("desk.reasons", "{field} {listed} not {requested}"),
    colorWhiteNotBlue: e("desk.reasons", "color white not blue"),
    boxOf200Not100: e("desk.reasons", "box of 200 not 100"),
    sendToClinicalReview: e("desk.reasons", "Send to clinical review."),
  },

  // ---------- Screen 5: plan ----------
  "desk.plan": {
    heading: e("desk.plan", "Plan"),
    timelineHeading: e("desk.plan", "Coverage to the target"),
    timelineOnHand: e("desk.plan", "On hand"),
    timelineRestock: e("desk.plan", "Restock day"),
    timelineMargin: e("desk.plan", "Safety margin"),
    dayLabel: e("desk.plan", "day {day}"),
    reachesDay: e("desk.plan", "Reaches day {day}"),
    aloneSummary: e("desk.plan", "A alone: day 9. C alone: day 10. Together: day 15."),
    planCases: e("desk.plan", "{item} x {cases} cases"),
    totalCost: e("desk.plan", "Total cost"),
    usualPriceCost: e("desk.plan", "Same count at the usual price"),
    costsMore: e("desk.plan", "Costs {amount} more than the usual price"),
    blockedItemPrice: e("desk.plan", "Price of the blocked item"),
    shortByOne: e("desk.plan", "Short of the target by 1 day"),
    shortByDays: e("desk.plan", "Short of the target by {n} days"),
    noPlan: e("desk.plan", "No plan reaches the target. Items that passed the spec check cannot cover the gap."),
    holdAButton: e("desk.plan", "Hold 5 cases at Supplier A"),
    holdCButton: e("desk.plan", "Hold 3 cases at Supplier C"),
    holdButton: e("desk.plan", "Hold {cases} cases at {supplier}"),
    planSummary: e("desk.plan", "Hold {lines}. This covers through day {day}. Total cost {total}."),
    planSummaryLine: e("desk.plan", "{item} x {cases} cases at {supplier}"),
    planSummaryJoin: e("desk.plan", "{left} and {right}"),
    planSummaryNoPlan: e("desk.plan", "No plan reaches the target. Items that passed the spec check cannot cover the gap."),
    inHouseHeading: e("desk.plan", "In-house first"),
    inHousePartial: e("desk.plan", "A transfer of {cases} cases from {site} covers through day {day}. The supplier plan below covers the rest."),
    inHousePartialOne: e("desk.plan", "A transfer of 1 case from {site} covers through day {day}. The supplier plan below covers the rest."),
    inHouseFull: e("desk.plan", "The in-house transfer covers through the target day. No supplier order is needed."),
    inHouseGap: e("desk.plan", "A transfer from {site} arrives after stock runs out. The supplier plan below is still needed."),
    supplierAlternative: e("desk.plan", "Supplier plan, shown as an alternative."),
  },

  "desk.whyDetail": {
    productHeading: e("desk.whyDetail", "Product"),
    itemName: e("desk.whyDetail", "Item name"),
    itemNumber: e("desk.whyDetail", "Item number"),
    packSize: e("desk.whyDetail", "Pack size"),
    packSizeValue: e("desk.whyDetail", "Box of {box}, {boxes} boxes per case"),
    usagePerDay: e("desk.whyDetail", "Usage per day"),
    usageValue: e("desk.whyDetail", "{n} {unit} per day ({boxes} boxes)"),
    usageValueOne: e("desk.whyDetail", "{n} {unit} per day (1 box)"),
    unitGloves: e("desk.whyDetail", "gloves"),
    unitKits: e("desk.whyDetail", "kits"),
    unitSyringes: e("desk.whyDetail", "syringes"),
    unitMasks: e("desk.whyDetail", "masks"),
    unitDressings: e("desk.whyDetail", "dressings"),
    listedAlternate: e("desk.whyDetail", "Listed alternate (passed the spec check)"),
    listedAlternateValue: e("desk.whyDetail", "{item} {name}"),
    noAlternate: e("desk.whyDetail", "No listed item passed the spec check."),
    suppliersHeading: e("desk.whyDetail", "Suppliers that list it"),
    colSupplier: e("desk.whyDetail", "Supplier"),
    colItem: e("desk.whyDetail", "Item number"),
    colCases: e("desk.whyDetail", "Cases available"),
    colReady: e("desk.whyDetail", "Ready day"),
    colPrice: e("desk.whyDetail", "Sample price per case"),
    colStatus: e("desk.whyDetail", "Spec check"),
    readyDay: e("desk.whyDetail", "Day {day}"),
    pricePerCase: e("desk.whyDetail", "{price} per case"),
    listsIt: e("desk.whyDetail", "Passed the spec check"),
    blocked: e("desk.whyDetail", "Blocked: {reason}"),
  },

  "desk.internal": {
    heading: e("desk.internal", "Internal sites that may have it on hand (overstock)"),
    sampleLabel: e("desk.internal", "Sample data"),
    qty: e("desk.internal", "{n} cases may be on hand"),
    qtyOne: e("desk.internal", "1 case may be on hand"),
    transferHours: e("desk.internal", "Transfer in {n} hours"),
    transferHourOne: e("desk.internal", "Transfer in 1 hour"),
    transferDays: e("desk.internal", "Transfer in {n} days"),
    transferDayOne: e("desk.internal", "Transfer in 1 day"),
    distance: e("desk.internal", "{n} miles"),
    distanceOne: e("desk.internal", "1 mile"),
    requestTransfer: e("desk.internal", "Request transfer"),
    requested: e("desk.internal", "Transfer requested (sample)"),
    confirmTitle: e("desk.internal", "Sample transfer request"),
    confirmBody: e("desk.internal", "This is a sample. Nothing was sent."),
    confirmClose: e("desk.internal", "Close"),
    northCampus: e("desk.internal", "Sample North Campus storeroom"),
    centralWarehouse: e("desk.internal", "Sample Central Warehouse"),
    eastStoreroom: e("desk.internal", "Sample East Wing storeroom"),
    westClinic: e("desk.internal", "Sample West Clinic storeroom"),
  },

  // ---------- Screen 6: hold window on the supplier's site ----------
  "supplier.holdWindow": {
    sampleLine: e("supplier.holdWindow", SAMPLE_LINE),
    heading: e("supplier.holdWindow", "Hold request from the Hospital Supply Substitution Desk"),
    item: e("supplier.holdWindow", "Item"),
    cases: e("supplier.holdWindow", "Cases"),
    price: e("supplier.holdWindow", "Price"),
    arrivalDay: e("supplier.holdWindow", "Arrival day"),
    heldFor: e("supplier.holdWindow", "Held for 30 minutes"),
    answerWithin: e("supplier.holdWindow", "Please answer within 3 minutes."),
    demoHold: e("supplier.holdWindow", "Demo hold. This sample site does not reduce its stock count."),
    confirmButton: e("supplier.holdWindow", "Confirm hold"),
    cancelButton: e("supplier.holdWindow", "Cancel"),
    overStock: e("supplier.holdWindow", "{cases} cases available"),
    overStockA: e("supplier.holdWindow", "5 cases available"),
  },

  // ---------- Screen 7: holds ----------
  "desk.holds": {
    heading: e("desk.holds", "Holds"),
    reference: e("desk.holds", "Reference"),
    countdown: e("desk.holds", "Time left"),
    expiresAt: e("desk.holds", "Expires"),
    active: e("desk.holds", "Active"),
    expired: e("desk.holds", "Hold expired. The plan was recalculated."),
    notConfirmed: e("desk.holds", "Not confirmed. Check with {supplier} before trying again."),
    notConfirmedA: e("desk.holds", "Not confirmed. Check with Supplier A before trying again."),
    skipToExpiryButton: e("desk.holds", "Skip to expiry"),
    empty: e("desk.holds", "No holds yet."),
  },

  // ---------- Screen 8: privacy panel ----------
  "desk.privacy": {
    heading: e("desk.privacy", "What left this page"),
    colWho: e("desk.privacy", "Who"),
    colReceived: e("desk.privacy", "Received"),
    colNotSent: e("desk.privacy", "Not sent"),
    specsOnly: e("desk.privacy", "Specs only"),
    holdSent: e("desk.privacy", "Item {item}, {cases} cases"),
    holdSentA: e("desk.privacy", "Item A-101, 5 cases"),
    supplierNotSent: e("desk.privacy", "On hand, daily use, days left, usual price, other suppliers' quotes"),
    aiProvider: e("desk.privacy", "Your AI provider"),
    aiReceived: e("desk.privacy", "What you typed, the spec, supplier answers, the match results and the plan's case counts. Case counts hint at how much you need."),
    aiNotSent: e("desk.privacy", "On hand, daily use, days left and usual price, unless you type them in the chat"),
    aiNotUsed: e("desk.privacy", "Not used. No AI provider was contacted."),
    fda: e("desk.privacy", "FDA"),
    fdaReceived: e("desk.privacy", "One device identifier"),
    fdaNotSent: e("desk.privacy", "Everything else"),
    fixedLine: e("desk.privacy", "Quotes send specs only. A hold sends the item and hold quantity to that supplier, after you confirm. Each site's host also sees a normal page request from your browser."),
    empty: e("desk.privacy", "Nothing has left this page yet."),
  },

  // ---------- Screen 9: receipt ----------
  "desk.receipt": {
    sampleLine: e("desk.receipt", SAMPLE_LINE),
    heading: e("desk.receipt", "Receipt"),
    need: e("desk.receipt", "Need"),
    plan: e("desk.receipt", "Plan"),
    references: e("desk.receipt", "Hold references"),
    expiry: e("desk.receipt", "Expiry"),
    blockedReasons: e("desk.receipt", "Reasons for blocked items"),
    sources: e("desk.receipt", "Sources"),
    times: e("desk.receipt", "Times"),
    printButton: e("desk.receipt", "Print receipt"),
  },

  // ---------- Screen 10: FDA record check ----------
  "desk.fda": {
    heading: e("desk.fda", "Real FDA record, separate from the sample catalog."),
    note: e("desk.fda", "Not for medical care decisions."),
    lookupButton: e("desk.fda", "Look up this record"),
    latexNotStated: e("desk.fda", "Latex: not stated. Blocked until reviewed."),
    latexNotMadeWith: e("desk.fda", "Latex: labeled as not made with latex"),
    latexContains: e("desk.fda", "Latex: labeled as containing latex. Blocked."),
    conflict: e("desk.fda", "The record conflicts with itself."),
    noStructuredField: e("desk.fda", "No structured field in this record."),
    notFound: e("desk.fda", "No record found for this identifier."),
    savedCopy: e("desk.fda", "Saved copy from {date}"),
    lookupFailed: e("desk.fda", "FDA lookup failed. Showing the saved copy."),
    recordOnly: e("desk.fda", "This result is about this record only. It does not change any sample item's result."),
  },

  // ---------- Screen 11: assistant ----------
  "desk.assistant": {
    heading: e("desk.assistant", "Ask the desk"),
    intro: e("desk.assistant", "The assistant can read this page and ask the three sample supplier sites after you agree on a card."),
    sampleQuestion1: e("desk.assistant", "Ask the sample suppliers for exam glove quotes."),
    loading: e("desk.assistant", "Connecting the assistant. If this message stays, the assistant could not load. You can still use the page directly."),
    optionalNote: e("desk.assistant", "Optional. The desk, walkthrough and plan all work without a key. Add your own AI provider key only if you want to chat with the desk."),
  },

  // ---------- No-key walkthrough ----------
  "desk.walkthrough": {
    step1: e("desk.walkthrough", "The blocked glove"),
    step2: e("desk.walkthrough", "The shortage"),
    step3: e("desk.walkthrough", "Three consent cards"),
    step4: e("desk.walkthrough", "Results"),
    step5: e("desk.walkthrough", "Neither supplier alone is enough, the split is."),
    step6: e("desk.walkthrough", "Holds"),
    step7: e("desk.walkthrough", "Privacy panel and receipt"),
    nextButton: e("desk.walkthrough", "Next"),
    backButton: e("desk.walkthrough", "Back"),
    resetButton: e("desk.walkthrough", "Reset"),
    unreachable: e("desk.walkthrough", "Could not reach {supplier}."),
    useSavedButton: e("desk.walkthrough", "Use saved sample answers"),
    savedLabel: e("desk.walkthrough", "Saved sample answers"),
    stepOf: e("desk.walkthrough", "Step {n} of 7"),
  },

  // ---------- Screen 12: supplier home pages ----------
  "supplier.a": {
    sampleLine: e("supplier.a", SAMPLE_LINE),
    siteName: e("supplier.a", "Sample Supplier A"),
  },
  "supplier.b": {
    sampleLine: e("supplier.b", SAMPLE_LINE),
    siteName: e("supplier.b", "Sample Supplier B"),
  },
  "supplier.c": {
    sampleLine: e("supplier.c", SAMPLE_LINE),
    siteName: e("supplier.c", "Sample Supplier C"),
  },
  "supplier.common": {
    itemsHeading: e("supplier.common", "Sample items"),
    colItem: e("supplier.common", "Item"),
    colSize: e("supplier.common", "Size"),
    colMaterial: e("supplier.common", "Material"),
    colLatex: e("supplier.common", "Latex"),
    colSterility: e("supplier.common", "Sterility"),
    colSingleUse: e("supplier.common", "Single use"),
    colGrade: e("supplier.common", "Grade"),
    colPowder: e("supplier.common", "Powder"),
    colColor: e("supplier.common", "Color"),
    colEachesPerBox: e("supplier.common", "Eaches per box"),
    colBoxesPerCase: e("supplier.common", "Boxes per case"),
    colCasesAvailable: e("supplier.common", "Cases available"),
    colPricePerCase: e("supplier.common", "Price per case"),
    colCostPerEach: e("supplier.common", "Cost per each"),
    colArrives: e("supplier.common", "Arrives"),
    arrivesDay: e("supplier.common", "day {day}"),
    supplierDoesNotJudge: e("supplier.common", "This site lists its items. The desk checks the specs."),
    backToDesk: e("supplier.common", "Back to the Hospital Supply Substitution Desk"),
    assistantHeading: e("supplier.common", "Ask {supplier}"),
    assistantIntro: e("supplier.common", "The assistant can quote listed sample items by spec. It does not decide a match."),
    assistantNeedsKey: e("supplier.common", "Add your AI provider key in AI model settings below to use the assistant."),
    assistantConnected: e("supplier.common", "Assistant connected to this page."),
    assistantLoadFailed: e("supplier.common", "Assistant could not load. You can still use the page directly."),
    assistantConnecting: e("supplier.common", "Connecting the assistant. If this message stays, loading failed. You can still use the page directly."),
    assistantDataNotice: e("supplier.common", "Your messages and this page's data go to the AI provider you choose in the settings below. You confirm anything that cannot be undone beforehand."),
    empty: e("supplier.common", "No sample items listed."),
    brand: e("supplier.common", "JustGreen Technology"),
    skipToContent: e("supplier.common", "Skip to main content"),
    themeToggle: e("supplier.common", "Switch light or dark theme"),
    casesLeft: e("supplier.common", "{n} cases left"),
    casesLeftOne: e("supplier.common", "1 case left"),
    statusOk: e("supplier.common", "OK"),
    statusLow: e("supplier.common", "Low"),
    statusCritical: e("supplier.common", "Critical"),
    barAriaLabel: e("supplier.common", "{value}. {status}"),
    whyCritical: e("supplier.common", "Why critical?"),
    whyLow: e("supplier.common", "Why low?"),
    dialogTitle: e("supplier.common", "Why this bar needs attention"),
    dialogClose: e("supplier.common", "Close"),
    valueVsTarget: e("supplier.common", "{value}. Target: {target}."),
    ruleDays: e("supplier.common", "3 days left or fewer is Critical."),
    ruleCritical: e("supplier.common", "Covering less than 40% of the target is Critical."),
    ruleLow: e("supplier.common", "Covering less than 70% of the target is Low."),
    triggeredBy: e("supplier.common", "This bar: {bar}."),
    deskPlanNote: e("supplier.common", "Open the desk to see the plan."),
  },
});

// Pages that must each show the fixed sample line.
export const PAGES = Object.freeze(["desk.common", "desk.receipt", "supplier.a", "supplier.b", "supplier.c", "supplier.holdWindow"]);

/**
 * Pick the singular copy entry when the count is exactly 1.
 *
 * :param plural: Entry used for every count other than 1.
 * :param singular: Entry used when the count is 1.
 * :param n: Count.
 * :return: The chosen copy entry.
 */
export function countEntry(plural, singular, n) {
  return Number(n) === 1 ? singular : plural;
}
