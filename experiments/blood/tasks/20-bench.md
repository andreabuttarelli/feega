Work ONLY in experiments/blood (you may READ ../../inspect and ../../npx/dist). No external network, no installs, no git commit or push. Never start a server you do not stop yourself. Headless Playwright is allowed. No code comments.

Goal: one command, `node bench/run.mjs`, that measures the Blood UI against the original with the same method, and writes bench/RESULTS.md (one dated row per run, never overwrite older rows) and prints which numbers got worse than the previous run.

Original: the engine UI on http://127.0.0.1:4791 (viewport 1024x720, scale 2). Blood: feega/build/web/dist served by feega/web/serve.mjs on a free port.

Measure for both: bytes downloaded by the UI itself, raw and gzip, without the user's page in the iframe; time from navigation to first painted UI (median of 10 cold loads); JS heap plus wasm memory after load; frame time p50 and p95 and dropped frames during 3 s of wheel pan and of ctrl+wheel zoom; time from a key press in the chat field to the pixels changing; idle CPU over 5 s; percentage of differing pixels between the two screenshots, with a diff picture.

The Blood UI has far fewer features than the original: say so at the top of RESULTS.md, so no number reads as a fair total. Also say what each number does not measure.
If a measure cannot be taken honestly, write "not measured" and why.
Write tasks/REPORT-20.md, max 20 lines.
