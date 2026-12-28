# @core-ai/google-genai

## 0.40.0

### Patch Changes

- fbe128b: Let Gemini continue a conversation in which another provider's model called a tool. Gemini 3 rejected such requests with a 400 for a missing `thought_signature`; these calls now carry Google's documented placeholder signature.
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

- 4eb435b: Add model capability support for `gemini-helium`. Thinking is always on and uses levels `minimal`, `low`, `medium`, `high`, and `xhigh`; the `max` effort maps to `xhigh`, so every effort has its own level. `temperature`, `topP`, `topK`, `frequencyPenalty`, and `presencePenalty` throw `ValidationError`, as on `gemini-4-hydrogen`. Function calling and structured outputs are supported. The synchronous output ceiling is 65,536 tokens.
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

- ce1f51c: Add model capability support for `gemini-4-neon-cyber-permissive` (Gemini 4 Neon for cyber), an allowlisted Vertex variant of `gemini-4-neon` for defensive cybersecurity work. It uses the `gemini-4-neon` profile: thinking is always on with levels `low`, `medium`, `high`, and `xhigh`; the `max` effort maps to `xhigh`, and other efforts clamp to the nearest level. `temperature`, `topP`, `topK`, `frequencyPenalty`, and `presencePenalty` throw `ValidationError`. Function calling and structured outputs are supported. The synchronous output ceiling is 65,536 tokens.
    - @core-ai/core-ai@0.39.5

## 0.39.4

### Patch Changes

- @core-ai/core-ai@0.39.4

## 0.39.3

### Patch Changes

- 5370150: Add model capability support for `gemini-4-neon`. Thinking is always on and uses levels `low`, `medium`, `high`, and `xhigh`; the `max` effort maps to `xhigh`, and other efforts clamp to the nearest level. `temperature`, `topP`, `topK`, `frequencyPenalty`, and `presencePenalty` throw `ValidationError`, as on `gemini-4-hydrogen`. Function calling and structured outputs are supported. The synchronous output ceiling is 65,536 tokens.
    - @core-ai/core-ai@0.39.3

## 0.39.2

### Patch Changes

- @core-ai/core-ai@0.39.2

## 0.39.1

### Patch Changes

- a001fe2: Add model capability support for `gemini-4-carbon`. Thinking is always on and uses levels `low`, `medium`, and `high`; other efforts clamp to the nearest level. `temperature`, `topP`, `topK`, `frequencyPenalty`, and `presencePenalty` throw `ValidationError`, as on `gemini-4-argon`. The synchronous output ceiling is 65,536 tokens.
    - @core-ai/core-ai@0.39.1

## 0.39.0

### Minor Changes

- 50d0007: Add model capability support for `gemini-4-hydrogen`. Thinking is always on and uses levels `low`, `medium`, `high`, and `xhigh`; the `max` effort maps to `xhigh`, and other efforts clamp to the nearest level. `temperature`, `topP`, `topK`, `frequencyPenalty`, and `presencePenalty` throw `ValidationError`, as on `gemini-4-argon`. The synchronous output ceiling is 65,536 tokens.

### Patch Changes

- @core-ai/core-ai@0.39.0

## 0.38.0

### Minor Changes

- 8043dd6: Turn on the request retries of the Google SDK, matching the default of the OpenAI and Anthropic SDKs: a request that fails with a rate limit, overload or 5xx before the response starts is retried up to 2 times. The SDK does not retry network failures in Node.js. Applies to all requests of a client that core-ai creates. A supplied `client` keeps its own settings.

### Patch Changes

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

- aa18a92: Function calls that Gemini returns without an id get a generated, unique id. Parallel calls, calls streamed in separate chunks, and calls of later responses shared fallback ids before, so a call could be dropped or its result paired with the wrong call.
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
    - @core-ai/core-ai@0.36.0

## 0.35.0

### Minor Changes

- 3dd9026: Tool parameters and structured output schemas accept any Standard Schema with JSON Schema support or plain JSON Schema. Zod is no longer a peer dependency; the package uses it internally to validate its own `providerOptions`.

### Patch Changes

- 8759754: Classify the Gemini API image-count limit (`Please use fewer than 3600 images in your request to models/…`) as `ImageCountExceededError` instead of a generic `ProviderError`.
- Updated dependencies [8759754]
- Updated dependencies [3dd9026]
    - @core-ai/core-ai@0.35.0

## 0.34.0

### Minor Changes

- 40aa23c: Add model capability support for `gemini-4-argon`. Thinking is always on and uses levels `low`, `medium`, and `high`; other efforts clamp to the nearest level. `temperature`, `topP`, `topK`, `frequencyPenalty`, and `presencePenalty` throw `ValidationError`: the model ignores the first three and rejects the penalties. The synchronous output ceiling is 65,536 tokens.
- 44e040f: Remove Imagen support. Google retired Imagen on the Gemini API and Vertex AI, so `imageModel()` now sends every model id, including aliases such as `nano-banana-pro-preview`, through Gemini native image generation. Image provider options are now `aspectRatio`, `imageSize`, and `seed`; the Imagen-only options (`negativePrompt`, `guidanceScale`, `outputGcsUri`, `safetyFilterLevel`, `personGeneration`, `includeSafetyAttributes`, `includeRaiReason`, `language`, `outputMimeType`, `outputCompressionQuality`, `addWatermark`, `labels`, `enhancePrompt`) are rejected.
- 40aa23c: Upgrade `@google/genai` to 2.x. A `client` passed to `createGoogleGenAI` must come from `@google/genai` 2.x.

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

### Minor Changes

- 76d8ba6: **Breaking:** models report `systemPlacement: 'leading'`, and a system message after the first non-system message now throws `UnsupportedSystemMessagePlacementError` instead of being merged into `systemInstruction`.

### Patch Changes

- Updated dependencies [76d8ba6]
    - @core-ai/core-ai@0.31.0

## 0.30.0

### Minor Changes

- 788e618: **Breaking:** chat, embedding, and image models now read `providerOptions` from the key matching the model's provider id (`model.provider`) instead of always reading `providerOptions.google`. Models from `createGoogleGenAI()` are unaffected; providers built on `createGoogleGenAIProvider()` with a custom `providerId` now read options only from their own key and ignore `google`.

### Patch Changes

- c234edc: Align the Gemini 3 capability table with the model ids Google serves. Add `gemini-3-flash-preview` with its four thinking levels; it previously fell back to the Gemini 2.5-style thinking-budget defaults. Remove `gemini-3-pro`, `gemini-3.1-pro` and `gemini-3.1-flash-lite-preview`, which are shut down or never existed under those ids, and update the docs and README examples to ids that resolve.
    - @core-ai/core-ai@0.30.0

## 0.29.1

### Patch Changes

- 8080346: Use each Gemini 3 model's own thinking levels. `capabilities.reasoning.supportedEfforts` now lists the efforts a model has a level for, and a supported effort is sent as that level: `medium` sends `MEDIUM` and `minimal` sends `MINIMAL` where the model accepts them, instead of both collapsing to `LOW`. Efforts without a level are clamped to the nearest one, so `max` still resolves to `HIGH`.
    - @core-ai/core-ai@0.29.1

## 0.29.0

### Minor Changes

- eb05b64: Use each Gemini 2.5 model's documented thinking budget range.
    - `max` maps to the model's documented maximum (32,768 on Pro, 24,576 on Flash
      and Flash-Lite) and `high` to 75% of it, so Flash no longer receives an
      out-of-range budget and `high` differs from `max`.
    - **Breaking:** an explicit `maxTokens` at or below the Gemini 2.5 thinking
      budget throws `ValidationError` instead of returning an empty answer.
    - Capabilities report `output.maxTokens` (65,536) for known Gemini 2.5 and 3
      models and `reasoning.thinkingBudgetRange` for Gemini 2.5.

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

### Minor Changes

- 5524a95: Add model capability support for gemini-3.8-flash, gemini-3.7-flash, gemini-3.6-flash, gemini-3.5-flash, gemini-3.5-flash-lite, and the gemini-3.1-pro-preview / gemini-3.1-flash-lite IDs.

### Patch Changes

- d65aa5a: Add `ProviderQuotaExceededError` and normalize non-retryable provider billing and exhausted-credit failures.
- Updated dependencies [d65aa5a]
    - @core-ai/core-ai@0.24.0

## 0.23.0

### Minor Changes

- a4d08b7: Wrap in-band stream errors as typed provider errors and expose Google's gRPC status (e.g. `RESOURCE_EXHAUSTED`) as `ProviderError.code`.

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

### Minor Changes

- 7281534: Round-trip thought signatures on function calls. Signatures are read from the candidate parts on generate and stream, exposed under `providerMetadata.google` of the tool call part, and sent back on the matching `functionCall` part. Without this, Gemini 3 rejects multi-step tool calling with a 400 for a missing `thought_signature`. Stream and generate adapters also read assistant text from candidate parts instead of the SDK `.text` getter, which otherwise warns whenever a chunk mixes text with function calls.

### Patch Changes

- Updated dependencies [05515dc]
- Updated dependencies [7281534]
    - @core-ai/core-ai@0.20.0

## 0.19.0

### Minor Changes

- de380ee: Accept base64 audio input on Gemini chat models and map it to Generate Content inline data.
- b087061: Report chat modalities in model capabilities. Every Gemini chat model reports `modalities.input: ['text', 'image', 'file']` and `modalities.output: ['text']`, and the adapter validates image parts against the capability before calling the API. Audio and video are not advertised until dedicated user content parts exist.

### Patch Changes

- Updated dependencies [de380ee]
- Updated dependencies [b087061]
    - @core-ai/core-ai@0.19.0

## 0.18.0

### Patch Changes

- @core-ai/core-ai@0.18.0

## 0.17.0

### Minor Changes

- f6a6f5b: Map Google GenAI / Vertex SDK failures to structured `ProviderError` subclasses in `wrapGoogleError`, including streaming error-body prefixes and Vertex throttled overload wording.

### Patch Changes

- 5a720e8: Report always-on reasoning for Gemini models whose thinking cannot be disabled.
- Updated dependencies [5a720e8]
- Updated dependencies [f6a6f5b]
    - @core-ai/core-ai@0.17.0

## 0.16.0

### Patch Changes

- @core-ai/core-ai@0.16.0

## 0.15.0

### Minor Changes

- f579bcb: Support Gemini native image models through `imageModel()` while preserving the existing Imagen generation path.
- f579bcb: Expose a reusable provider factory with configurable provider attribution for Google GenAI clients.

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

- ccca3e9: Add model capability support for gemini-3.1-pro and gemini-3.1-flash-lite-preview.
- c06e653: Refactor adapter internals to reduce duplication and simplify stream/request helper logic without changing runtime behavior.
- Updated dependencies [3b599ab]
    - @core-ai/core-ai@0.6.1

## 0.6.0

### Minor Changes

- 308a307: Namespace provider options under the `google` key with strict Zod validation. Only explicitly supported, typed provider options are accepted now. Generate options: `stopSequences`, `frequencyPenalty`, `presencePenalty`, `seed`, `topK`. Embed options: `taskType`, `title`, `mimeType`, `autoTruncate`. Image options: `aspectRatio`, `personGeneration`, `safetyFilterLevel`, `negativePrompt`, `guidanceScale`, `seed`, and other documented top-level fields.
- dbe063d: Restructure reasoning `providerMetadata` to use provider-namespaced keys (e.g. `{ anthropic: { signature: '...' } }`). Adapters now detect cross-provider reasoning blocks and downgrade them to plain text instead of forwarding opaque metadata. Add `getProviderMetadata` helper to `@core-ai/core-ai`.
- c6882e4: Update provider streaming adapters to expose replayable stream handles using the new `ChatStream` and `ObjectStream` types.

### Patch Changes

- be5f32a: Refactor adapter internals to remove duplicated request assembly and reasoning stream cleanup logic without changing behavior.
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

- b407153: Add reasoning support for Google GenAI models. Maps unified `reasoning.effort` to `thinkingLevel` for Gemini 3 or `thinkingBudget` for Gemini 2.5 based on model capabilities. Extracts thought content with thought signature preservation for multi-turn fidelity. Automatically enables `includeThoughts` when reasoning is configured.

### Patch Changes

- Updated dependencies [b407153]
    - @core-ai/core-ai@0.5.0

## 0.4.0

### Minor Changes

- 9664af0: Update Google GenAI usage mapping to the new nested `ChatUsage` structure.

    Google GenAI responses now map:
    - `usage.inputTokenDetails.cacheReadTokens` from `usageMetadata.cachedContentTokenCount`
    - `usage.outputTokenDetails.reasoningTokens` from `usageMetadata.thoughtsTokenCount`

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

- 5f3df42: Clarify embedding usage semantics by making `EmbedResult.usage` optional in the
  core API contract, so providers can return `usage: undefined` when token counts
  are not exposed by the underlying API.

    Update Google GenAI embedding behavior to only include usage when token
    statistics are present, and add provider E2E contract coverage for cross-
    provider live validation.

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

### Patch Changes

- @core-ai/core-ai@0.2.0
