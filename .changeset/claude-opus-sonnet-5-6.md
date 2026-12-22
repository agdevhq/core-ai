---
'@core-ai/anthropic': patch
---

Add model capability support for `claude-opus-5-6` and `claude-sonnet-5-6`. Adaptive thinking is always on and accepts `max` effort. Forced tool choice and non-default sampling parameters are rejected on every request. The output ceiling is 128,000 tokens. Both models accept up to 256 strict tools per request and have no limit on union-typed parameters.
