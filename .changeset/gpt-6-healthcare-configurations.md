---
'@core-ai/openai': patch
---

Add model capability support for `gpt-6.3-astra-healthcare`, `gpt-6.1-terra-healthcare`, and `gpt-6-luna-healthcare`. These Healthcare configurations share the profile of GPT-6.3 Astra, GPT-6.1 Terra, and GPT-6 Luna: the models reason by default and accept `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `temperature` and `topP` are rejected while reasoning is enabled. `gpt-6.3-astra-healthcare` also accepts audio input as an inline `input_audio` data URL. OpenAI serves these configurations on the Responses API only.
