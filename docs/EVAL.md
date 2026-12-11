# Assistant eval

`src/ai/eval/cases.ts` holds the eval set: 51 requests on five small canvases, in 11 categories
(position, size, rotate, layers, delete and copy, swap, by content, text, canvas, layout, unclear),
plus 21 held-out phrasings that are never tuned against. Each case checks the resulting design
(for example "the dog photo ended in the bottom right and is still on the canvas"), not the exact
commands, so any correct answer passes.

## Run it

```bash
npm run eval                                        # the built-in rules (no model)
llama-server -m models/<model>.gguf --mmproj models/<mmproj>.gguf -c 4096 --port 8080
npm run eval -- --server http://127.0.0.1:8080 --describe   # the real model on a Mac
```

Reports go to `eval-results/` (Markdown and JSON). The server run uses the same prompt, the same
per-canvas JSON schema and the same reply parsing as the phone (`src/ai/providers/server.ts`).

## What the numbers mean

- **Built-in rules** (the fallback when no model is installed, and the web preview):
  51 of 51 on the eval set, 10 of 21 held out. The rules were tuned against the eval set, so the
  held-out score is the honest one: they only understand phrasings they were written for.
- **The model**: not measured yet. That needs the GGUF files and llama-server on a Mac (or the
  phone). Speed on a Mac says nothing about speed on an iPhone 14 Plus; measure that on the phone.
- A tests guard keeps the set honest: a provider that changes nothing must fail every case except
  the "unclear" ones, so no check can pass by accident.

## Tuning done without the model

Prompt and snapshot changes made on reasoning, not yet measured on the model:
- the canvas snapshot names where each frame is ("top left"), to match "the one on the left";
- the prompt states default amounts (bigger = ×1.25, a little = ×1.1), edge formulas, "only
  change the axis the user named", that "the title" means the text box, and three short examples;
- the system prompt is about 2,200–2,900 characters (roughly 600–800 tokens) on the eval canvases,
  well inside the 4,096-token context.

When the model runs, compare the eval set and held-out scores with and without these changes and
keep what helps.
