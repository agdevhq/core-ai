---
'@core-ai/langfuse': patch
---

Record `completionStartTime` on streamed generations (`stream` and `streamObject`), so Langfuse shows time to first token, streaming latency and output tokens per second. The time is taken at the first event that carries output: a reasoning, text, tool call or object delta. Block start and end events and `finish` don't count, because a `reasoning-start` can arrive long before any reasoning text. Streams without output events record no completion start. Non-streaming calls are unchanged.

`createLangfuseMiddleware`, `createLangfuseEmbeddingMiddleware` and `createLangfuseImageMiddleware` take a `metadata` option that is added to every observation of the wrapped model, for example where the model is hosted. A call's own `metadata` wins on the same key.
