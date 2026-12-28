# @core-ai/mistral

## 0.40.0

### Patch Changes

- @core-ai/core-ai@0.40.0

## 0.39.12

### Patch Changes

- c6d51db: Fix reasoning efforts for Mistral Large 4. `mistral-large-4`, `mistral-large-4-0`, and `mistral-large-latest`, which now resolves to Large 4, report always-on reasoning with `low`, `medium`, and `high`. `minimal` is sent as `low` instead of `none`, which the API rejects with HTTP 400. `medium` is sent as `medium` instead of `high`.
    - @core-ai/core-ai@0.39.12

## 0.39.11

### Patch Changes

- 69e8465: Add the `promptCacheKey` provider option, sent as `prompt_cache_key`, and report cached prompt tokens in `usage.inputTokenDetails.cacheReadTokens`.
- Updated dependencies [331ab99]
    - @core-ai/core-ai@0.39.11

## 0.39.10

### Patch Changes

- @core-ai/core-ai@0.39.10

## 0.39.9

### Patch Changes

- fe70011: Add model capability support for `mistral-5-flash`, `mistral-5-0-flash`, `mistral-5-nano`, and `mistral-5-0-nano`. Mistral 5 Flash and Nano accept text and image input and always reason: `reasoning_effort` takes `low`, `high`, or `max` (`minimal` and `medium` are sent as `low`) and the models think when it is omitted. No sampling restrictions, and support Chat Completions function calling.
    - @core-ai/core-ai@0.39.9

## 0.39.8

### Patch Changes

- @core-ai/core-ai@0.39.8

## 0.39.7

### Patch Changes

- @core-ai/core-ai@0.39.7

## 0.39.6

### Patch Changes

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

### Minor Changes

- 8043dd6: Turn on the request retries of the Mistral SDK: a request that fails transiently before the response starts is retried with exponential backoff. No retry is scheduled once 30 seconds have passed since the first attempt, so the last one can start a few seconds later. Applies to all requests of a client that core-ai creates. A supplied `client` keeps its own settings.

### Patch Changes

- 8043dd6: Map the error type `invalid_request_prompt_too_long` to `ContextLengthExceededError`, so an oversized prompt no longer surfaces as a plain `ProviderError`.
- Updated dependencies [8043dd6]
    - @core-ai/core-ai@0.38.0

## 0.37.0

### Patch Changes

- 83344f4: Map network failures, such as a connection that drops mid-stream, to a retryable `ServiceUnavailableError` instead of a bare `TypeError` or an unclassified `ProviderError`. The network error code is available as `code`.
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

- aa18a92: Support tool discovery by emulation: the discovery tool and discovered tools are declared as ordinary function tools.

### Patch Changes

- aa18a92: Streams emit `tool-call-start` before a tool call's first `tool-call-delta`, like the other adapters. The first delta came first before.
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
    - @core-ai/core-ai@0.36.0

## 0.35.0

### Minor Changes

- 3dd9026: Tool parameters and structured output schemas accept any Standard Schema with JSON Schema support or plain JSON Schema. Zod is no longer a peer dependency; the package uses it internally to validate its own `providerOptions`.

### Patch Changes

- 8759754: Classify the image-count limit (`Total number of images exceeds the maximum allowed of 8.`) as `ImageCountExceededError` instead of a generic `ProviderError`.
- Updated dependencies [8759754]
- Updated dependencies [3dd9026]
    - @core-ai/core-ai@0.35.0

## 0.34.0

### Patch Changes

- @core-ai/core-ai@0.34.0

## 0.33.0

### Minor Changes

- f8ee0cb: Add Mistral Small 4, Medium 3.5, and Large 4, and Z.ai GLM 5.3 hosted on the Mistral API. These models accept adjustable reasoning: `reasoning.effort` is sent as `reasoning_effort` (`none` or `high` for the Mistral models; `low`, `high`, or `max` for GLM). Older pinned ids and Magistral models still omit the parameter.

### Patch Changes

- @core-ai/core-ai@0.33.0

## 0.32.0

### Patch Changes

- Updated dependencies [fbf70a5]
    - @core-ai/core-ai@0.32.0

## 0.31.0

### Minor Changes

- 76d8ba6: Models report `systemPlacement: 'anywhere'`, and requests run the system message placement check. System messages are still sent where they appear.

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

- d98a0cb: Report per-tool strict schemas as unsupported in model capabilities; a tool with `strict: true` throws `ToolSchemaStrictnessError` before any provider I/O.
- Updated dependencies [d98a0cb]
    - @core-ai/core-ai@0.25.0

## 0.24.0

### Patch Changes

- 7792a13: Map Mistral `service tier capacity exceeded` errors to `ModelOverloadedError` on 5xx and in-band (no HTTP status), aligning backend-capacity errors with Azure `NoCapacity` and Anthropic `overloaded_error`. Previously they landed on `ServiceUnavailableError`.
- d65aa5a: Add `ProviderQuotaExceededError` and normalize non-retryable provider billing and exhausted-credit failures.
- Updated dependencies [d65aa5a]
    - @core-ai/core-ai@0.24.0

## 0.23.0

### Minor Changes

- a4d08b7: Wrap in-band stream errors as typed provider errors and expose the Mistral error type as `ProviderError.code`.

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

### Minor Changes

- de380ee: Reject unsupported audio user content before converting it to Mistral document input.
- b087061: Resolve capabilities per model instead of returning one shared value. Vision families (`mistral-large`, `mistral-medium`, `mistral-small`, `magistral-*`, `ministral-*`, `pixtral-*`) advertise `modalities.input: ['text', 'image', 'file']`, while text-only families (`codestral`, `devstral-*`, `open-mistral-*`, `open-mixtral-*`) advertise `['text']` and reject images before the request is sent. Unknown model IDs stay multimodal capable. `modalities.output` is `['text']` for all chat models.

    Lookup prefers an exact model ID and falls back to the family with the `-latest` alias and `-YYMM` version suffix removed. Mistral added vision to each family at a specific release, so pinned versions from before that release are reported as text-only: Mistral Large before `-2512`, Mistral Small before `-2503`, Magistral before `-2509`, and Ministral before `-2512`.

### Patch Changes

- Updated dependencies [de380ee]
- Updated dependencies [b087061]
    - @core-ai/core-ai@0.19.0

## 0.18.0

### Patch Changes

- @core-ai/core-ai@0.18.0

## 0.17.0

### Minor Changes

- f6a6f5b: Map Mistral SDK failures to structured `ProviderError` subclasses in `wrapMistralError`, including service-tier capacity as unavailable and client timeouts as retryable unavailable.

### Patch Changes

- 9cee947: Preserve historical reasoning when sending conversation history to Mistral. Native Mistral reasoning is replayed as a thinking chunk only when the target model supports reasoning input; otherwise (foreign reasoning, or a model that does not support reasoning such as codestral) it is injected into the assistant message as `<thinking>` text. This matches the OpenAI, Anthropic, and Kimi adapters and avoids replaying thinking chunks to models that reject them.
- Updated dependencies [5a720e8]
- Updated dependencies [f6a6f5b]
    - @core-ai/core-ai@0.17.0

## 0.16.0

### Minor Changes

- 5e57ec7: Upgrade `@mistralai/mistralai` to v2 and use its package exports for error and component imports.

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

### Minor Changes

- de090e2: Expose a shared ModelCapabilities contract on ChatModel and via provider get\*ModelCapabilities helpers so consumers can inspect reasoning support without duplicating provider maps.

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

- @core-ai/core-ai@0.10.2

## 0.10.1

### Patch Changes

- @core-ai/core-ai@0.10.1

## 0.10.0

### Patch Changes

- @core-ai/core-ai@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [657ca1f]
    - @core-ai/core-ai@0.9.0

## 0.8.0

### Minor Changes

- abb5d6f: Standardize library error handling with `CoreAIError`, `ValidationError`, and provider-aware abort errors.

### Patch Changes

- Updated dependencies [abb5d6f]
    - @core-ai/core-ai@0.8.0

## 0.7.1

### Patch Changes

- d94fd45: Refactor shared model-id, provider utility, and capability mapping helpers across providers without changing public behavior.
- Updated dependencies [3f8addd]
- Updated dependencies [d94fd45]
    - @core-ai/core-ai@0.7.1

## 0.7.0

### Minor Changes

- 7ed8b49: **Breaking:** Require Zod 4 (`^4.0.0`) and replace `zod-to-json-schema` with Zod 4's native `z.toJSONSchema()`. The `zod-to-json-schema` library produced empty JSON schemas for Zod 4 schemas, breaking tool parameter conversion. A new `zodSchemaToJsonSchema` utility is exported from `@core-ai/core-ai` for consumers that need direct Zod-to-JSON-Schema conversion.

### Patch Changes

- Updated dependencies [7ed8b49]
    - @core-ai/core-ai@0.7.0

## 0.6.1

### Patch Changes

- c06e653: Refactor adapter internals to reduce duplication and simplify stream/request helper logic without changing runtime behavior.
- Updated dependencies [3b599ab]
    - @core-ai/core-ai@0.6.1

## 0.6.0

### Minor Changes

- 308a307: Namespace provider options under `mistral` key with Zod validation. Generate options: `stopSequences`, `frequencyPenalty`, `presencePenalty`, `randomSeed`, `parallelToolCalls`, `promptMode`, `safePrompt`. Embed options: `outputDtype`, `encodingFormat`, `metadata`.
- dbe063d: Restructure reasoning `providerMetadata` to use provider-namespaced keys (e.g. `{ anthropic: { signature: '...' } }`). Adapters now detect cross-provider reasoning blocks and downgrade them to plain text instead of forwarding opaque metadata. Add `getProviderMetadata` helper to `@core-ai/core-ai`.
- c6882e4: Update provider streaming adapters to expose replayable stream handles using the new `ChatStream` and `ObjectStream` types.

### Patch Changes

- Updated dependencies [308a307]
- Updated dependencies [dbe063d]
- Updated dependencies [c6882e4]
    - @core-ai/core-ai@0.6.0

## 0.5.1

### Patch Changes

- 6627888: Fix release publish race: remove prepublishOnly to avoid concurrent tsup builds failing to resolve @core-ai/core-ai.
- Updated dependencies [6627888]
    - @core-ai/core-ai@0.5.1

## 0.5.0

### Minor Changes

- b407153: Add reasoning support for Mistral Magistral models. Extracts thinking chunks from response content and streams as reasoning events. No effort mapping needed as Magistral models always reason at full capacity.

### Patch Changes

- Updated dependencies [b407153]
    - @core-ai/core-ai@0.5.0

## 0.4.0

### Minor Changes

- 9664af0: Update Mistral usage mapping to the new nested `ChatUsage` structure.

    Mistral usage now reports cache and reasoning details in nested fields with zero
    defaults:
    - `usage.inputTokenDetails.cacheReadTokens = 0`
    - `usage.inputTokenDetails.cacheWriteTokens = 0`
    - `usage.outputTokenDetails.reasoningTokens = 0`

    `usage.totalTokens` and top-level `usage.reasoningTokens` are no longer returned.

### Patch Changes

- Updated dependencies [9664af0]
    - @core-ai/core-ai@0.4.0

## 0.3.0

### Minor Changes

- 8b1540e: Add first-class structured output support with `generateObject()` and
  `streamObject()` across core and all provider chat models.

    This introduces schema-driven typed object generation, structured output
    streaming events, and standardized structured-output errors while keeping
    provider strategy logic inside provider packages.

### Patch Changes

- Updated dependencies [8b1540e]
- Updated dependencies [5f3df42]
    - @core-ai/core-ai@0.3.0

## 0.2.1

### Patch Changes

- 37e0cc6: Broaden Zod compatibility to support both Zod 3 and Zod 4 across all packages.

    This updates published Zod ranges and raises the minimum `zod-to-json-schema`
    version to one that supports Zod 4, preventing peer dependency conflicts for
    projects already using Zod 4.

- Updated dependencies [37e0cc6]
    - @core-ai/core-ai@0.2.1

## 0.2.0

### Minor Changes

- ff7da7c: Add a new `@core-ai/mistral` provider package powered by the latest
  `@mistralai/mistralai` SDK, including chat generation, streaming, tool-calling,
  and embeddings support.

### Patch Changes

- @core-ai/core-ai@0.2.0
