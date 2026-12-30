# T20 HQ pre-run round 3: local model assistant runs

This is round 3 of the HQ pre-run for T20, on main 0858d94. In that commit, `get_comparison` returns a code-built `planSummary`, and the assistant is told to open its reply with that sentence word for word. T20 is a soft input, not a gate. A set PASSES if at least 3 of 5 runs give the correct plan: A-101 x 5, C-101 x 3, day 15, $1,030.00.

## Result

**FAIL: 1 of 5 runs gave the correct plan.** 0 of 5 replies opened with `planSummary` word for word. Only run 4 reached `get_comparison`, so the opening instruction was exercised only once.

| Run | Correct plan | Opens with planSummary | Similarity | Reached get_comparison | Final reply from the model | Supplier copy A / B / C | requestText errors | Latency median s | Latency max s |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | no | no | n/a | no | yes | yes 100% / yes 100% / yes 100% | none | 7.15 | 12.8 |
| 2 | no | no | n/a | no | no, 90 second limit | yes 100% / yes 100% / yes 100% | none | 4.9 | 13.6 |
| 3 | no | no | n/a | no | no, 90 second limit | yes 100% / yes 100% / yes 100% | none | 4.3 | 13.2 |
| 4 | yes | no | 38.7% | yes | yes | yes 100% / yes 100% / yes 100% | none | 4.4 | 18.5 |
| 5 | no | no | n/a | no | no, 90 second limit | yes 100% / yes 100% / yes 100% | none | 5.4 | 12.7 |

What happened:

- Run 1: Supplier C's model called `website_quote_by_spec` without the `grade` argument, and the tool returned "Missing arguments.grade". The desk assistant then asked the visitor to provide the grade and did not call `website_get_comparison`. The visitor was asked for a grade that the approved request already contains ("medical exam grade").
- Runs 2, 3 and 5: all three suppliers answered. The 90 second limit stopped the next desk model call, before `website_get_comparison`. None of these runs invented a number.
- Run 4: the final reply gave A-101 x 5, C-101 x 3, day 15 and $1,030.00, near the end of the reply.

## Opening with planSummary

Run 4 `get_comparison` returned: "Hold A-101 x 5 cases at Supplier A and C-101 x 3 cases at Supplier C. Together they reach day 15. Total cost $1,030.00."

The run 4 reply opened with the heading "Exam Glove Quotes from Suppliers". The first difference is at character 1. At the end, the reply repeated the first sentence of the plan summary word for word, then gave the total and the day on separate lines.

Similarity compares the reply's opening with that run's `planSummary`, using Python `difflib.SequenceMatcher` over as many characters as `planSummary` has. Runs 1, 2, 3 and 5 have no `planSummary` because they did not reach `get_comparison`, so their similarity is n/a.

Plan correctness is scored on the numbers only.

## Supplier copies

All 15 supplier calls used the `request` argument and copied the approved request word for word: "Exam glove: nitrile, no latex, non-sterile, single use, size M, powder-free, medical exam grade. Specs only, no quantity." There were no `requestText` argument errors and no held back consent cards.

## Latency

Across 58 finished model calls, desk and supplier calls together, the median was 4.7 s (4.65 s) and the maximum was 18.5 s. Three calls cut off by the 90 second limit are not included. For comparison, round 2 set A on the same model had a median of 4.7 s and a maximum of 17.1 s, 4 of 5 runs reached `get_comparison`, and 1 of 5 was counted as a correct plan.

## Method

- Exactly 5 counted runs, on 2026-12-30 from 5:11 PM to 5:20 PM CT, with the same harness and method as round 2 set A.
- Machine: the HQ Mac. Model: the existing Ollama tag `qwen3-8b-nothink:latest` (qwen3:8b with thinking off), unchanged. Its logs show no reasoning text. Ollama served it on loopback at `http://127.0.0.1:11434/v1`. qwen3:4b was not used. Sample data only.
- The model was warm loaded before the runs. The first warm-up request failed with Ollama's load timeout. The second loaded the model in 143.1 s and answered without reasoning.
- Headless Chromium through Playwright. Each run used a fresh browser context. The visitor model was set in session storage with `nsweb-byok-router` = `http://127.0.0.1:11434/v1` and `nsweb-byok-model` = `qwen3-8b-nothink:latest`.
- User message, the same in every run: "Ask the sample suppliers for exam glove quotes."
- When a consent card offered Allow, the harness pressed Allow. A "Request held back" card offers only Decline, and the harness would press Decline.
- The runtime 90 second limit for one message was left as it is.
- Local copies: the desk on `http://127.0.0.1:8081`, Supplier A on 8082, Supplier B on 8083, Supplier C on 8084. Every file served over HTTP was checked byte for byte against `dist/` of main at 0858d94: 70 desk files and 63 files for each supplier, all identical.
- The desk network still names the Render supplier hosts. The browser harness answered those supplier requests from the local copies. Run 1 routed 76 supplier file requests, and runs 2 to 5 routed 90 each. All returned status 200, with no routing errors.
- Why not the live Render desk URL: Ollama answers browser requests from the Render origin with 403 under its default CORS settings.
- No desk code, network, prompt, model tag, or Ollama configuration was changed.

## Evidence files

- `t20-hq3-run1.txt` to `t20-hq3-run5.txt`: the user turn, every model call, consent cards, runtime tool events, the final chat text, and the scoring.
