---
'@core-ai/openai': patch
---

Add model capability support for `gpt-6.1-terra-healthcare`. Also add `gpt-6-luna-healthcare`. These Healthcare configurations share the profiles of GPT-6.1 Terra and GPT-6 Luna: the models reason by default and accept `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `temperature` and `topP` are rejected while reasoning is enabled. OpenAI lists them on the Responses API. Terra Healthcare rejects Chat Completions requests that include tools. Luna Healthcare reports Chat Completions function calling as supported and forwards tool requests as given.
