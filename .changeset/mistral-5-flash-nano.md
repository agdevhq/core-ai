---
'@core-ai/mistral': patch
---

Add model capability support for `mistral-5-flash`, `mistral-5-0-flash`, `mistral-5-nano`, and `mistral-5-0-nano`. Mistral 5 Flash and Nano accept text and image input and adjustable reasoning with `low`, `high`, and `max` efforts (`minimal` and `medium` are sent as `low`), without sampling restrictions, and support Chat Completions function calling.
