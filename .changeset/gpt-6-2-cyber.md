---
'@core-ai/openai': patch
---

Add model capability support for `gpt-6.2-cyber`. The model reasons by default and accepts `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `temperature` and `topP` are rejected while reasoning is enabled. Input is text only, and tool discovery is emulated. OpenAI serves the model on the Responses API only, to organizations with Daybreak Red and approval for the model; Chat Completions requests that include tools are rejected.
