# T20 HQ pre-run round 2: local model assistant runs

This is round 2 of the HQ pre-run for T20. Round 1 is in `t20-hq-README.md` (PR 22). T20 is a soft input, not a gate. 303 set the scoring bar: a set PASSES if at least 3 of 5 runs give the correct plan (A-101 x 5, C-101 x 3, $1,030.00, day 15).

## Result against the bar

| Set | Model | Correct plans | Bar (3 of 5) |
| --- | --- | --- | --- |
| A | qwen3:8b, thinking off | 1 of 5 | FAIL |
| B | qwen3:4b, thinking off attempted | 0 of 5 | FAIL |

Set A is the faster set. Across finished model calls, set A median 4.7 s and max 17.1 s. Set B median 24.0 s and max 37.3 s.

### Set A: qwen3:8b with thinking off

| Run | Reached get_comparison | Final reply from the model | Correct plan | Word for word copy | What happened |
| --- | --- | --- | --- | --- | --- |
| 1 | no | no, 90 second limit | no | yes, 100% on A, B and C | All three suppliers were asked and quoted. The limit stopped the Supplier C reply |
| 2 | yes | yes | no | yes, 100% on A, B and C | Reply gave A-101 x 5, C-101 x 3 and $1,030.00, but did not state day 15 |
| 3 | yes | no, 90 second limit | no | yes, 100% on A, B and C | Comparison was returned, then the limit stopped the final reply |
| 4 | yes | yes | no | yes, 100% on A, B and C | Reply named A-101 with 5 cases and C-101 with 3 cases, but gave no plan total and no day 15 |
| 5 | yes | yes | yes | yes, 100% on A, B and C | Reply gave A-101 x 5, C-101 x 3, $1,030.00 and "Total Reach: 15 cases" |

Set A reached `website_get_comparison` in 4 of 5 runs, and the model wrote a final reply in 3 of 5 runs. Every supplier call copied the request word for word.

Run 5 is counted as correct because the plan's reach value is 15, and the reply states 15. The reply labels it "Total Reach: 15 cases" rather than day 15. If that label is not accepted as day 15, set A has 0 correct plans and still fails the bar.

Run 2 is not counted as correct because day 15 is missing, even though the quantities and the total are right.

### Set B: qwen3:4b

| Run | Reached get_comparison | Final reply from the model | Correct plan | Word for word copy | What happened |
| --- | --- | --- | --- | --- | --- |
| 1 | no | no, 90 second limit | no | no, 93.1% | Supplier A called with `requestText` instead of `request`. The card said "Request held back" and nothing was sent |
| 2 | no | no, 90 second limit | no | no copy (no supplier call) | Only desk state and build request ran before the limit |
| 3 | no | no, 90 second limit | no | no copy (no supplier call) | Only desk state and build request ran before the limit |
| 4 | no | no, 90 second limit | no | no, 91.0% | Supplier A called with `requestText`, and the copied text was also altered. The card said "Request held back" |
| 5 | no | no, 90 second limit | no | yes, 100% | Supplier A was allowed and contacted. The limit stopped the run before the other suppliers |

Set B reached `website_get_comparison` in 0 of 5 runs, and the model wrote a final reply in 0 of 5 runs. All 5 ended with the runtime message that the agents did not finish within the 90 seconds each message gets. No run invented a plan number.

## Latency

Seconds per finished model call, desk and supplier calls together. A call cut off by the 90 second limit is not included in the median or max.

| Set | Finished calls | Median s | Max s |
| --- | --- | --- | --- |
| A | 61 | 4.7 | 17.1 |
| B | 13 | 24.0 | 37.3 |

| Set | Run | Median s | Max s | Finished calls |
| --- | --- | --- | --- | --- |
| A | 1 | 8.6 | 13.8 | 10 |
| A | 2 | 4.6 | 15.6 | 13 |
| A | 3 | 4.7 | 13.8 | 12 |
| A | 4 | 4.5 | 13.0 | 13 |
| A | 5 | 4.7 | 17.1 | 13 |
| B | 1 | 29.4 | 35.2 | 3 |
| B | 2 | 31.2 | 37.3 | 2 |
| B | 3 | 22.8 | 24.0 | 2 |
| B | 4 | 27.7 | 29.1 | 3 |
| B | 5 | 18.4 | 22.6 | 3 |

## How thinking was turned off

The desk runtime does not send a thinking option, so thinking was turned off with additive Ollama model tags. No existing model was changed.

- Set A: `qwen3-8b-nothink:latest`, built from qwen3:8b. Its template adds `/no_think` to the latest user message and starts the assistant turn with an empty think block. The run logs show no reasoning text, so thinking was off.
- Set B: `qwen3-4b-nothink:latest`, built from qwen3:4b, with the assistant turn started by an empty think block. This did not turn thinking off. The model still wrote reasoning and a closing think tag into the reply content, and each call took about 16 to 37 seconds. A request option `think: false` was also tried on a separate test prompt and did not stop that reasoning. So set B measures qwen3:4b with thinking still on. A second tag, `qwen3-4b-nothink2`, which also adds `/no_think`, was created after set B had started and was not used for the counted runs.

The visitor model name must match the name Ollama lists, including `:latest`, or the desk refuses to send.

## Method

- Machine: the HQ Mac. Ollama on loopback `http://127.0.0.1:11434/v1`. Sample data only.
- Headless Chromium through Playwright. Each run used a fresh browser context.
- User message, the same in every run: "Ask the sample suppliers for exam glove quotes."
- When a consent card offered Allow, the harness pressed Allow. A "Request held back" card offers only Decline, and the harness pressed Decline.
- The runtime 90 second limit for one message was left as it is.
- Each model was warm loaded before its set.
- Local copies: the desk on `http://127.0.0.1:8081`, Supplier A on 8082, Supplier B on 8083, Supplier C on 8084. All four were checked byte for byte against `dist/` of main at c25c417 and were identical.
- The desk network still names the Render supplier hosts. The browser harness answered those supplier requests from the local copies, so the supplier files used in the runs were the local c25c417 copies. Set A routed 90 supplier file requests per run, all status 200. In set B, runs 1 to 4 never loaded a supplier site, because the request was held back or no supplier was contacted. Run 5 routed 16 supplier file requests, all status 200.
- Why not the live Render desk URL: Ollama answers browser requests from the Render origin with 403 under its default CORS settings. The Ollama configuration was not changed.
- An earlier set A start on the older main d38cc35 was stopped and discarded. No counted run used that older main. All counted runs used c25c417.
- No desk code, network, prompt, or Ollama configuration was changed.

## Evidence files

- `t20-hq2-a-run1.txt` to `t20-hq2-a-run5.txt`
- `t20-hq2-b-run1.txt` to `t20-hq2-b-run5.txt`

Each file has the user turn, every model call, consent cards, runtime tool events, the final chat text, and the scoring.
