---
'@core-ai/openai': patch
---

Add model capability support for `gpt-6.3-astra-healthcare`. The model reasons by default and accepts `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `none` is unsupported. `temperature` and `topP` are rejected while reasoning is enabled. OpenAI serves it on the Responses API only; Chat Completions requests that include tools are rejected.
