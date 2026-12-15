---
'@core-ai/openai': patch
---

Add model capability support for `gpt-6.1-terra-healthcare`. This Healthcare configuration shares the profile of GPT-6.1 Terra: the model reasons by default and accepts `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `temperature` and `topP` are rejected while reasoning is enabled. OpenAI serves it on the Responses API only; Chat Completions requests that include tools are rejected.
