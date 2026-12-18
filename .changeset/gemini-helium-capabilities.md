---
'@core-ai/google-genai': patch
---

Add model capability support for `gemini-helium`. Thinking is always on and uses levels `minimal`, `low`, `medium`, `high`, and `xhigh`; the `max` effort maps to `xhigh`, and other efforts are sent as the level of the same name. `temperature`, `topP`, `topK`, `frequencyPenalty`, and `presencePenalty` throw `ValidationError`, as on `gemini-4-hydrogen`. Function calling and structured outputs are supported. The synchronous output ceiling is 65,536 tokens.
