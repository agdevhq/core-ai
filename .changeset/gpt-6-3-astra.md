---
'@core-ai/openai': patch
---

Add model capability support for `gpt-6.3-astra`. The model reasons by default and accepts `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `temperature` and `topP` are rejected while reasoning is enabled. Tool calling requires the Responses API; Chat Completions requests that include tools are rejected. Audio input is accepted on the Responses API as an inline `input_audio` data URL. Chat Completions does not advertise audio for this model.
