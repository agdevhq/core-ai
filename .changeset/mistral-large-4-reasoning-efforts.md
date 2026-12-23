---
'@core-ai/mistral': patch
---

Fix reasoning efforts for Mistral Large 4. `mistral-large-4`, `mistral-large-4-0`, and `mistral-large-latest`, which now resolves to Large 4, report always-on reasoning with `low`, `medium`, and `high`. `minimal` is sent as `low` instead of `none`, which the API rejects with HTTP 400. `medium` is sent as `medium` instead of `high`.
