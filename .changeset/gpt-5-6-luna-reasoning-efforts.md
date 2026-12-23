---
'@core-ai/openai': patch
---

Fix reasoning efforts for `gpt-5.6-luna`. It now reports `low`, `medium`, and `high`. `minimal` is sent as `low`, because the API does not support `minimal` for this model.
