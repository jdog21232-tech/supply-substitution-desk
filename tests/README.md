# Tests

`npm test` runs `tests/*.test.mjs`.

The T11 core files are `gate.test.mjs`, `units.test.mjs`, `dates.test.mjs`, `coverage.test.mjs` and `plan.test.mjs`. They import planned modules under `shared/`. Those modules are not on main yet.

## Skip while modules are missing

If a planned module file is absent, each core test skips with a message that names the file. `npm test` and `npm run check` stay green.

When the module file exists, the tests run for real. A missing export or a wrong result fails. No further test change is required for the tests to turn on.

To force a missing module to fail (the TDD red run):

```shell
npm run test:core
```

That script sets `CORE_TESTS_STRICT=1`. CI does not run `test:core` until the modules land. Default `npm test` still skips.

## Documented API

Field names follow `shared/spec-fields.mjs` and the sample files in `data/`.

### `shared/spec-fields.mjs` (already on main)

`CLINICAL_FIELDS`, `NONCLINICAL_FIELDS`, `ALLOWED_VALUES`, `NOT_STATED`.

### `shared/gate.mjs`

`gateItem(request, item)`

- `request`: `{ spec, color, eachesPerBox, boxesPerCase }`
- `item`: catalog item, with `spec` and the nonclinical fields
- returns `{ result, reasons, nonclinical, review }`
- `result` is `meets_all_listed_specs`, `nonclinical_differences`, or `blocked`
- `reasons` is a list of `{ field, text }` in this order: latex, sterility, singleUse, material, grade, powder, size, category, pack size
- `nonclinical` lists strings such as `color white not blue` and `box of 200 not 100`
- `review` is `Send to clinical review.` when blocked, otherwise null

### `shared/units.mjs`

- `casesToEaches(cases, eachesPerBox, boxesPerCase)` returns whole eaches
- `formatCostPerEach(priceCentsPerCase, eachesPerCase)` returns a four-decimal dollar string such as `$0.0920`
- `compareCostPerEach(left, right)` returns a negative number when `left` is cheaper. Each side is `{ priceCentsPerCase, eachesPerBox, boxesPerCase }`. Compare with whole-number cross-multiplication.
- `requireWholeCount(value)` returns the value or throws for `-1`, `1.5`, `"5"`, `NaN`

### `shared/dates.mjs`

- `dayNumberFromDates(today, arrival)` takes `"YYYY-MM-DD"` strings and returns the whole calendar-day count. Day 0 is today.

### `shared/coverage.mjs`

- `coverSupply({ onHandEaches, dailyUseEaches, deliveries })` returns `{ reach, gap }`
- `deliveries` is `[{ arrivalDays, eaches }, ...]`
- `displayReachDay(reach)` returns `"day N"` with `N` rounded down
- daily use `0` throws `Daily use must be more than 0`

### `shared/plan.mjs`

- `rankCatalogItems({ request, scenario, items })` returns `{ ranked, blocked }`
- `ranked` entries include `itemId` and `rank`
- `blocked` entries include `itemId` and `rank: null`
- `buildSupplyPlan({ request, scenario, items, holds })` returns `{ lines, totalCents, reach, gap, message }`
- `lines` is `[{ itemId, supplierId, cases }, ...]`
- `scenario` uses `onHandEaches`, `dailyUseEaches`, `restockDay`, `safetyMarginDays`, `targetDay`
- `holds` is `[{ itemId, cases, expired }]`
- `message` is null when the target is met, otherwise `Short of the target by 1 day` or `Short of the target by N days`

Money in results is whole cents in `totalCents`. The section 3.2 dollar strings match `totalCents / 100`.

## Page tests in a real browser

`browser-flow.test.mjs` serves the four assembled sites from `dist/` on four free ports in a row, starting at 24100, and opens them in headless Chrome. It needs no packages: `tests/support/browser.mjs` speaks the DevTools protocol over the WebSocket that Node ships with, and `tests/support/sites.mjs` starts and stops the site servers. The local demo ports 8081 to 8084 are never used.

The tests skip when Chrome is not installed or does not start. Set `CHROME_PATH` to use a Chrome or Chromium binary in another place. No AI key is used. The assistant's consent step is started by calling the engine's consent hook, the same way the site runtime starts it.

## Exact-number tests

`math-exact.test.mjs` asserts exact values for coverage days, gap days, case counts, unit conversions, prices, totals and cost differences. Each expected value is worked out by hand from the sample data, and the working is in a comment next to it.
