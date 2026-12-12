# AI routing and research (December 2026)

Model choices live in `src/ai/router-config.ts`. Every route is marked `candidate` until our own
fixture eval for the task has been run against it. Changing a model is a config edit plus an eval
run, never a code change.

## Decisions

| Task | Primary | Fallback | Why |
| --- | --- | --- | --- |
| `food_parse` | OpenAI `gpt-5-mini` | Anthropic `claude-haiku-5-5` | Lowest published calorie error when the model only parses foods and grams and a food database supplies nutrients ([FoodScribe](https://www.medrxiv.org/content/10.64898/2026.07.15.26358181v1.full): 70 kcal MAE vs 101 for Claude Sonnet 4.6 and 181 for DeepSeek V3.2). Haiku 5.5 is a low-cost, unbenchmarked fallback. |
| `workout_parse` | Anthropic `claude-haiku-5-5` | Google `gemini-3.1-flash-lite` | No public benchmark exists. Simple extraction, so the cheapest fast models with schema-constrained output. Our fixture eval decides. |
| `coaching` | Anthropic `claude-sonnet-5-5` | OpenAI `gpt-5.5` | [MoveBench](https://arxiv.org/pdf/2610.26185) ranks Claude 4.6 Opus first (0.943), then GPT-5.2 (0.929) and GPT-5.5 (0.927). Sonnet 5.5 is the current, lower-cost Claude tier. |
| Calorie and macro math | none | none | Deterministic code in `src/domain`. |

## Findings that shaped the design

- **Models should not output nutrient numbers.** FoodScribe has the LLM return foods, grams and a
  confidence, then matches each food to USDA FoodData Central and scales nutrients by weight. That
  is traceable and avoids invented values, so `food_parse` returns no calories or macros.
- **Even reproducible models are often incoherent.** Across 20 model configurations, a median 18%
  of answers had macros more than 10% away from their calories by the 4/4/9 rule
  ([MAKE 2026](https://www.mdpi.com/2504-4990/8/10/331)). Our domain layer flags that mismatch on every item.
- **Photos (later phase):** across ten vision models, Gemini 3.0 Flash was most accurate (calorie CCC
  0.767, MAE 80.7 kcal) and Gemini 3.1 Flash Lite was nearly as good at about half the cost with the
  best ingredient recognition. Claude Haiku 4.5 scored lowest on recognition. GPT-5 Mini failed to
  return parseable output on 6.6% of images, so schema validation plus a fallback is required
  ([bioRxiv 2026](https://www.biorxiv.org/content/10.64898/2026.07.26.740845v1.full)). Asking for
  "the visible portion" beat "a standard serving"; a self-critique second pass did not help.
- **Generic coaching doesn't move behaviour.** A 7-week trial found little effect when advice wasn't
  tailored to the user's own logs ([arXiv 2511.20652](https://arxiv.org/html/2511.20652v1)). Coaching
  here receives only the user's facts and must cite them; `src/ai/grounding.ts` rejects any reply
  with a number that isn't in those facts.

## UX conventions applied

- Logging must keep momentum: several capture paths (text, photo, barcode), a fast editable draft,
  one-tap correction of a single item, then save. No mandatory precision on the first save
  ([source](https://dev.to/johns23424234324234/food-logging-ux-should-preserve-momentum-not-demand-precision-2d0g)).
  The schemas follow this: low-confidence AI output is shown for confirmation, and soft limits warn
  instead of blocking.
- Bottom tab navigation on phones, a rail on tablets, a sidebar on laptops; 44 px minimum touch
  targets; an unlogged day is shown as "not logged", never as 0 kcal.

## Before a route moves from `candidate` to `verified`

1. Collect 50 to 100 real inputs per task with known answers (reference nutrients from FoodData
   Central for food; hand-labelled sets for workouts; rubric-graded replies for coaching).
2. Run each candidate model and record accuracy, schema failure rate, p90 latency and cost per call.
3. Verify each provider's exact model ID when its adapter is written.
