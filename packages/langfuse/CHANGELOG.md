# @core-ai/langfuse

## 0.40.0

### Minor Changes

- 01bbe92: Record `toolChoice` on Langfuse chat generations, and the available tool definitions when content recording is enabled.

### Patch Changes

- @core-ai/core-ai@0.40.0

## 0.39.12

### Patch Changes

- @core-ai/core-ai@0.39.12

## 0.39.11

### Patch Changes

- Updated dependencies [331ab99]
    - @core-ai/core-ai@0.39.11

## 0.39.10

### Patch Changes

- @core-ai/core-ai@0.39.10

## 0.39.9

### Patch Changes

- @core-ai/core-ai@0.39.9

## 0.39.8

### Patch Changes

- @core-ai/core-ai@0.39.8

## 0.39.7

### Patch Changes

- @core-ai/core-ai@0.39.7

## 0.39.6

### Patch Changes

- d40e77d: Record `completionStartTime` on streamed generations (`stream` and `streamObject`), so Langfuse shows time to first token, streaming latency and output tokens per second. The time is taken at the first event that carries output: a reasoning, text, tool call or object delta. Block start and end events and `finish` don't count, because a `reasoning-start` can arrive long before any reasoning text. Streams without output events record no completion start. Non-streaming calls are unchanged.

    `createLangfuseMiddleware`, `createLangfuseEmbeddingMiddleware` and `createLangfuseImageMiddleware` take a `metadata` option that is added to every observation of the wrapped model, for example where the model is hosted. A call's own `metadata` wins on the same key.
    - @core-ai/core-ai@0.39.6

## 0.39.5

### Patch Changes

- @core-ai/core-ai@0.39.5

## 0.39.4

### Patch Changes

- @core-ai/core-ai@0.39.4

## 0.39.3

### Patch Changes

- @core-ai/core-ai@0.39.3

## 0.39.2

### Patch Changes

- @core-ai/core-ai@0.39.2

## 0.39.1

### Patch Changes

- @core-ai/core-ai@0.39.1

## 0.39.0

### Patch Changes

- @core-ai/core-ai@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [8043dd6]
    - @core-ai/core-ai@0.38.0

## 0.37.0

### Patch Changes

- Updated dependencies [83344f4]
    - @core-ai/core-ai@0.37.0

## 0.36.2

### Patch Changes

- @core-ai/core-ai@0.36.2

## 0.36.1

### Patch Changes

- @core-ai/core-ai@0.36.1

## 0.36.0

### Minor Changes

- 95a6ffa: Report chat usage under the key names Langfuse's managed model prices use, so cached input and reasoning output are no longer priced at $0. Cache tokens are now reported as `input_cache_read` and `input_cache_creation` (previously `cache_read_input` and `cache_creation_input`). `output` now includes reasoning tokens and the `reasoning_output` key is removed; the reasoning token count is recorded as `reasoningTokens` in the observation metadata instead.
- aa18a92: Record discovery calls in chat generation output next to tool calls.

### Patch Changes

- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
    - @core-ai/core-ai@0.36.0

## 0.35.0

### Minor Changes

- 3dd9026: Middleware types accept any `SchemaInput` for `generateObject` and `streamObject`, following `@core-ai/core-ai`'s Standard Schema support.

### Patch Changes

- Updated dependencies [8759754]
- Updated dependencies [3dd9026]
    - @core-ai/core-ai@0.35.0

## 0.34.0

### Patch Changes

- @core-ai/core-ai@0.34.0

## 0.33.0

### Patch Changes

- @core-ai/core-ai@0.33.0

## 0.32.0

### Patch Changes

- Updated dependencies [fbf70a5]
    - @core-ai/core-ai@0.32.0

## 0.31.0

### Patch Changes

- Updated dependencies [76d8ba6]
    - @core-ai/core-ai@0.31.0

## 0.30.0

### Patch Changes

- @core-ai/core-ai@0.30.0

## 0.29.1

### Patch Changes

- @core-ai/core-ai@0.29.1

## 0.29.0

### Patch Changes

- Updated dependencies [eb05b64]
    - @core-ai/core-ai@0.29.0

## 0.28.1

### Patch Changes

- @core-ai/core-ai@0.28.1

## 0.28.0

### Patch Changes

- @core-ai/core-ai@0.28.0

## 0.27.1

### Patch Changes

- @core-ai/core-ai@0.27.1

## 0.27.0

### Patch Changes

- @core-ai/core-ai@0.27.0

## 0.26.0

### Patch Changes

- @core-ai/core-ai@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [d98a0cb]
    - @core-ai/core-ai@0.25.0

## 0.24.0

### Patch Changes

- Updated dependencies [d65aa5a]
    - @core-ai/core-ai@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [a4d08b7]
    - @core-ai/core-ai@0.23.0

## 0.22.0

### Patch Changes

- Updated dependencies [717364e]
    - @core-ai/core-ai@0.22.0

## 0.21.0

### Patch Changes

- Updated dependencies [37c890d]
    - @core-ai/core-ai@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [05515dc]
- Updated dependencies [7281534]
    - @core-ai/core-ai@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [de380ee]
- Updated dependencies [b087061]
    - @core-ai/core-ai@0.19.0

## 0.18.0

### Patch Changes

- @core-ai/core-ai@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [5a720e8]
- Updated dependencies [f6a6f5b]
    - @core-ai/core-ai@0.17.0

## 0.16.0

### Patch Changes

- @core-ai/core-ai@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies [381fd9d]
    - @core-ai/core-ai@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [8e64097]
    - @core-ai/core-ai@0.14.0

## 0.13.1

### Patch Changes

- @core-ai/core-ai@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [de090e2]
    - @core-ai/core-ai@0.13.0

## 0.12.0

### Patch Changes

- @core-ai/core-ai@0.12.0

## 0.11.1

### Patch Changes

- 43d926e: Add `require` and `default` export conditions so packages resolve under CommonJS loaders such as tsx.
- Updated dependencies [43d926e]
    - @core-ai/core-ai@0.11.1

## 0.11.0

### Patch Changes

- Updated dependencies [b077b82]
    - @core-ai/core-ai@0.11.0

## 0.10.3

### Patch Changes

- @core-ai/core-ai@0.10.3

## 0.10.2

### Patch Changes

- fb9162a: Fix double-counting of cache and reasoning tokens in Langfuse usage breakdown. The `input` and `output` keys now report only non-overlapping token counts so Langfuse's aggregation sums correctly.
    - @core-ai/core-ai@0.10.2

## 0.10.1

### Patch Changes

- f67ed1a: Add Langfuse product and docs links to the package README.
- 589219e: Fix usageDetails keys to match Langfuse's expected naming convention (input, output, total, etc.) so that cost inference and UI aggregation work correctly.
    - @core-ai/core-ai@0.10.1

## 0.10.0

### Minor Changes

- 44034f4: Add a first-party Langfuse middleware package for chat, embedding, and image model telemetry.

### Patch Changes

- @core-ai/core-ai@0.10.0
