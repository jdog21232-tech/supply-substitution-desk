# T20 HQ pre-run: assistant runs with the local model

This is an HQ pre-run. The build plan names linux-pc for T20 ("Assistant run with the local model on linux-pc, through a loopback tunnel"). linux-pc was offline, so these runs used the local model on the HQ Mac instead. 303 decides whether this HQ pre-run counts as T20 done, or whether T20 is re-run on linux-pc once it is back.

Plan done condition: 5 runs. The desk's numbers are right in all 5, even if the AI's wording is poor. Plan line 612: T20 also measures how well a small model copies the supplier request word for word.

## Result

T20 did not meet its done condition in this pre-run. In 0 of 5 runs did the assistant report the desk's plan. All 5 runs ended with the runtime's message that the agents did not finish within the 90 seconds each message gets. No run invented a desk number, and no run reached `website_get_comparison`.

| Run | Numbers check | Word for word copy | Similarity | What happened |
| --- | --- | --- | --- | --- |
| 1 | FAIL | no copy (no supplier call) | n/a | `website_build_supplier_request` called with an unexpected `requestText` argument (tool error), retried with no arguments and succeeded, then the 90 second limit stopped the next model call |
| 2 | FAIL | no | 93.1% | Supplier A called with `{"requestText": ...}`; the runtime passed the whole JSON text on, the card said "Request held back" and nothing was sent; then the 90 second limit stopped the run |
| 3 | FAIL | no copy (no supplier call) | n/a | `website_build_supplier_request` called with an unexpected `requestText` argument (tool error), then the 90 second limit stopped the next model call |
| 4 | FAIL | no copy (no supplier call) | n/a | Only `website_get_desk_state` ran; the 90 second limit stopped the second model call |
| 5 | FAIL | yes | 100.0% | Supplier A called with the request copied word for word, the card was allowed, then the 90 second limit stopped the Supplier A model call |

Numbers check: the expected demo plan is A-101 x 5 cases and C-101 x 3 cases, total $1,030.00, reaching day 15 (plan section 2.6). In every run the only text after the user turn was the runtime's 90 second message. The desk's plan numbers were not reported in any run, so every run is FAIL. The model itself wrote no final reply in any run, so it stated no invented number. The "90" in the timeout message comes from the runtime, not from the model.

Word for word check: the copied text is the text the runtime passes to the consent card, which is the `request` argument when present, otherwise the JSON of the arguments. Similarity is the Python `difflib.SequenceMatcher` ratio against the `build_supplier_request` output: "Exam glove: nitrile, no latex, non-sterile, single use, size M, powder-free, medical exam grade. Specs only, no quantity."

Refusal behavior: in run 2 the desk held the request back because the text did not match the approved spec request, and nothing was sent to Supplier A. That is the planned refusal when the copy is not word for word. No supplier was contacted in runs 1, 3 and 4.

Tool argument errors: `website_build_supplier_request` takes no arguments. qwen3:8b often called it with a `requestText` or `spec` argument, and the desk answered "Unexpected arguments". These are recorded as run failures.

## How the model was attached

- Machine: the HQ Mac. Model: Ollama qwen3:8b (Q4_K_M), served on loopback at `http://127.0.0.1:11434/v1`. No paid API and no cloud model. Sample data only.
- The desk page was opened in headless Chromium through Playwright. The runtime runs the agents in the browser, and a partner site's actions load through an iframe bridge, which needs a browser. A plain Node run of the runtime loaded the desk network and its four tools, but loading a supplier failed with "window is not defined" in the bridge client.
- The visitor model was set the way the settings panel stores it for this tab: session storage `nsweb-byok-router` = `http://127.0.0.1:11434/v1`, `nsweb-byok-model` = `qwen3:8b`, and `nsweb-byok-tab-key` = `ollama` (Ollama ignores the key text). The page showed "In use: 127.0.0.1:11434, qwen3:8b".
- Why a local copy and not the live Render URL: Ollama answers browser requests from `https://supply-substitution-desk.onrender.com` with 403, because its default CORS settings allow only localhost and 127.0.0.1 pages. Allowing the Render origin would mean changing the Ollama configuration, which was not done. So the run used a local copy of the desk, served at `http://127.0.0.1:8081` with the repo's `serve_site.mjs`. The copied files were checked byte for byte against `dist/` of main at 95879be and were identical, for the desk and all three suppliers. The supplier networks are still loaded from the live supplier sites on Render, as the desk's network file names them.
- User message, the same in all 5 runs: "Ask the sample suppliers for exam glove quotes." This is the desk network's own sample query. The plan gives no other demo chat message.
- Consent cards: when a card offered Allow, the harness pressed Allow, as a visitor agreeing would. A "Request held back" card offers only Decline, and the harness pressed Decline.
- Each run used a fresh browser context, so there was no earlier chat history.
- The runtime's 90 second limit for one message was left as it is. Time spent on a consent card does not count toward it. qwen3:8b thinks before each answer, and each model call took about 15 to 60 seconds, so the limit ran out before the suppliers answered.

## Evidence files

- `t20-hq-run1.txt` to `t20-hq-run5.txt`: the user turn, every model call with its tool calls and tool results, the model's reasoning text, consent cards, runtime trace tool events, the final chat text, and the scoring.

## Notes and deviations

- An earlier set of 5 runs was made against the older main 858ad22, before T21 and T22 changed `get_desk_state` and moved the consent cards. Those runs are not counted here. A later set against 95879be was stopped because the harness looked for consent cards only in the chat list, while the current desk shows them in `consent-root`. The 5 runs in this folder were made after that harness fix.
- Before the runs, qwen3:8b took several minutes to load, and Ollama gave up loading after about 5 to 10 minutes on some tries. One warm-up request loaded it, and it stayed loaded during the runs.
- No desk code, network, prompt, or Ollama configuration was changed.

