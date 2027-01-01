# supply-substitution-desk

Hospital Supply Substitution Desk: Open Agentic Web Challenge entry by JustGreen Technology (sample data only).

This repository holds four static sites: a buyer desk and three fictional sample suppliers. Sample data. No patient data. This tool compares listed specifications. It does not decide clinical equivalence.

## Foundation (Dec 30)

Licence: Apache-2.0. See `LICENSE` and `NOTICE`. The browser runtime is copied from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) at the commit in `config/upstream.json`.

Public URLs live only in `config/origins.json`. If Render assigns a different name, change that file and run `npm run set-origins`.

```shell
npm test
npm run scan:public
npm run scan:wording
npm run check
npm run assemble
npm run serve-four
```

## Run it locally

From a fresh clone, with Node installed:

```shell
npm run demo:local
```

That starts the desk and the three sample supplier sites. No key is needed. Open the desk at http://127.0.0.1:8081

- Desk: http://127.0.0.1:8081
- Sample Supplier A: http://localhost:8082
- Sample Supplier B: http://localhost:8083
- Sample Supplier C: http://localhost:8084

Bar colors use one set of thresholds in `shared/bars.mjs`. Days left at or under 3 is Critical. A value under 40% of its target is Critical, under 70% is Low, and otherwise OK. Supplier stock uses the largest cases-available count on that page as the target. Each bar shows its number, a status word, and an aria-label. Healthy bars use #1F6B4A. Amber is #9A3412 in light mode and #FB923C in dark mode. Red is #9F1239 in light mode and #FB7185 in dark mode.

## Scans

`npm test` runs the files in `tests/`. `npm run scan:public` checks tracked files for content that must not be public. `npm run scan:wording` checks public wording. `npm run check` runs all three. CI runs the tests and both scans on every pull request and on pushes to `main`.

Local ports:

- Desk: http://127.0.0.1:8081
- Sample Supplier A: http://localhost:8082
- Sample Supplier B: http://localhost:8083
- Sample Supplier C: http://localhost:8084

The desk uses `127.0.0.1` because the runtime copies a saved key into a cookie that every port on the same host can read.

Refresh the vendored runtime from a clone of upstream:

```shell
node tools/sync-upstream.mjs /path/to/agentic-web
```

`dist/` is built by `npm run assemble` and committed. Do not edit it by hand.

Agents never handle keys or passwords. Visitors add their own AI provider key in the assistant settings if they use the chat.
