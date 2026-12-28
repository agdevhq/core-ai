# @core-ai/anthropic

## 0.40.0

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

- 5785305: Add model capability support for `claude-opus-5-6` and `claude-sonnet-5-6`. Adaptive thinking is always on and accepts `max` effort. Forced tool choice and non-default sampling parameters are rejected on every request. The output ceiling is 128,000 tokens. Both models accept up to 256 strict tools per request and have no limit on union-typed parameters.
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

- a001fe2: Add model capability support for `claude-fable-5-2` and `claude-mythos-5-2`. Adaptive thinking is always on and accepts `max` effort. Forced tool choice and non-default sampling parameters are rejected on every request. The output ceiling is 128,000 tokens.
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

- 83344f4: Map network failures, such as a connection that drops mid-stream or a request that times out, to a retryable `ServiceUnavailableError` instead of a bare `TypeError` or an unclassified `ProviderError`. The network error code is available as `code`.
- Updated dependencies [83344f4]
    - @core-ai/core-ai@0.37.0

## 0.36.2

### Patch Changes

- 52f79bd: Finish with `'tool-calls'` when a response completes tool calls but Claude stops with `end_turn` or `stop_sequence`, as the other providers do. Truncated tool calls keep their `'length'` finish.
    - @core-ai/core-ai@0.36.2

## 0.36.1

### Patch Changes

- @core-ai/core-ai@0.36.1

## 0.36.0

### Minor Changes

- aa18a92: Strict-capable Claude models report `maxUnionParameters: 16`, so strict tools with more than 16 union-typed parameters in total, nullable keys included, throw `ToolSchemaStrictnessError` locally instead of failing with a provider error.
- aa18a92: Support tool discovery natively on Claude 4.5 models and later: discovered tools are declared with `defer_loading` and loaded by `tool_reference` blocks, which keeps the prompt cache intact, and a never-referenced deferred placeholder keeps deferred loading active for the whole conversation. Older models emulate discovery with ordinary tools. The `emulateToolDiscovery` provider option forces emulation.
- aa18a92: Discovery results accept `providerOptions.anthropic.cacheControl` (augmenting `ToolDiscoveryResultMessageProviderOptions`, with the new `AnthropicToolDiscoveryResultMessageProviderOptions` type and schema), natively and emulated, so a step that ends with a discovery result can carry an explicit cache breakpoint. It counts toward the 4-breakpoint limit like any other.

### Patch Changes

- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
    - @core-ai/core-ai@0.36.0

## 0.35.0

### Minor Changes

- 3dd9026: Strict tool and structured output schemas keep properties named like JSON Schema keywords, such as `minimum` or `maxLength`, which were dropped before. **Breaking:** record value schemas (`additionalProperties` with a schema, e.g. `z.record()`) are sent as declared instead of being silently closed, which limited the model to an empty record. Anthropic rejects them with a 400, so model key/value data as an array of objects instead. Unsupported constraints are still dropped where they are schema keywords. Strict tools accept optional keys that accept `null` or declare a `default`. Strict tools and structured output schemas send such keys as required, which keeps them clear of Anthropic's limit of 24 optional parameters.
- 3dd9026: Tool parameters and structured output schemas accept any Standard Schema with JSON Schema support or plain JSON Schema. Zod is no longer a peer dependency; the package uses it internally to validate its own `providerOptions`.

### Patch Changes

- 8759754: Classify the media-count limit (`too many images and documents: 110 + 0 > 100` and `Too much media: 0 document pages + 102 images > 100`) as `MediaCountExceededError`. Images and document pages share one limit, so `maxMedia` is that limit and `actualMedia` the sum of both counts.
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

### Minor Changes

- fbf70a5: User and tool result messages accept `providerOptions.anthropic.cacheControl` for explicit cache breakpoints with their own TTL. The breakpoint goes on the last content block the message produces: a string user message is sent as one text block, a user message with parts marks its last part, and a tool result marks its `tool_result` block, including when consecutive tool results share one user turn. These breakpoints count toward the 4-breakpoint limit and the TTL ordering checks, and request-level `cacheControl` must match the TTL of a breakpoint on the last message. A user message with `cacheControl` that is empty or ends with an empty text part throws `ValidationError`.

### Patch Changes

- 61df45c: Serialize Messages API request bodies in a cache-friendly key order: after `model` come `tools`, `system` and `messages` (the order Anthropic caches them in), followed by per-request settings (`tool_choice`, `max_tokens`, thinking and output config, sampling and cache options). The API treats every order the same, but gateways that route prompt-cache lookups by the leading bytes of the body now see an identical prefix across turns and agent steps, even when a setting changes between them.
- Updated dependencies [fbf70a5]
    - @core-ai/core-ai@0.32.0

## 0.31.0

### Minor Changes

- 76d8ba6: **Breaking:** system messages are no longer joined into the top-level `system` prompt. Leading system messages are sent as one `system` text block each, which causes one cache miss on the first request after upgrading. On models that report `systemPlacement: 'before-reply'` (Claude Opus 4.8, Sonnet 5, Haiku 5.5 and later, and unrecognized model IDs), a later system message is sent in place as a `role: 'system'` message. It must directly follow a user or tool message and be last or followed by an assistant message. On earlier models, which report `'leading'`, a later system message throws `UnsupportedSystemMessagePlacementError`. System messages accept `providerOptions.anthropic.cacheControl` for per-message cache breakpoints with their own TTL, and requests that exceed 4 breakpoints, place a `1h` breakpoint after a `5m` one, or mismatch the TTL of a breakpoint on the last block now throw `ValidationError` before the request. System messages without non-whitespace text are dropped, since Anthropic rejects empty text blocks; one that sets `cacheControl` throws `ValidationError`.

### Patch Changes

- 76d8ba6: Model ID aliases ending in `-latest` or `-0` (such as `claude-3-7-sonnet-latest` and `claude-sonnet-4-0`) now resolve to the capabilities of the model they point at, and the Vertex ID `claude-3-5-sonnet-v2` is recognized as Claude 3.5 Sonnet. Before, they fell back to the defaults for unknown models, including `systemPlacement`, thinking mode, strict tool schemas, and output ceiling.
- Updated dependencies [76d8ba6]
    - @core-ai/core-ai@0.31.0

## 0.30.0

### Minor Changes

- 8f72823: **Breaking:** the Anthropic adapter now reads `providerOptions` from the key matching the model's provider id (`model.provider`) instead of always reading `providerOptions.anthropic`. Models from `createAnthropic()` are unaffected; providers built on `createAnthropicChatProvider()` with a custom `providerId` now read options only from their own key and ignore `anthropic`. Structured output (`generateObject`/`streamObject`) also writes its output config under the provider's own key.

### Patch Changes

- 265f1ff: Add model capability support for `claude-haiku-5-5`. Adaptive thinking accepts `max` effort, the output ceiling is 128,000 tokens, and non-default sampling parameters are rejected on every request. The only accepted explicit `topP` is `0.99`, and `temperature` and `topP` cannot be set together. Forced tool choice stays valid when reasoning is omitted.
    - @core-ai/core-ai@0.30.0

## 0.29.1

### Patch Changes

- 842a0d4: Report a response cut off at the context window as truncated.
    - A response that stops with `model_context_window_exceeded` now reports
      `finishReason: 'length'` instead of `'unknown'`.
    - Upgrade `@anthropic-ai/sdk` to `^0.114.0`, the first version whose
      `StopReason` type includes that value.
    - @core-ai/core-ai@0.29.1

## 0.29.0

### Minor Changes

- eb05b64: Size omitted output limits from the model and stream every request.
    - **Breaking:** an omitted `maxTokens` now uses `defaultMaxTokens` if you set
      it, otherwise the model's output ceiling (128,000 on Opus/Sonnet 4.6 and
      later, Fable, and Mythos; 64,000 on Claude 4.5), and 4,096 only for model ids
      without a known ceiling. `defaultMaxTokens` no longer defaults to 4,096.
    - **Breaking:** manual thinking budgets (Claude 4.5 and earlier) are no longer
      shrunk to fit `maxTokens`. A limit at or below the budget throws
      `ValidationError`. The `high` and `max` budgets are now 50% and 75% of the
      model's output ceiling (32,000 and 48,000 on Claude 4.5), so every budget
      fits an omitted `maxTokens`.
    - `generate()` and `generateObject()` stream internally and return the same
      result. Mid-stream errors such as `overloaded_error` surface as
      `ModelOverloadedError`, and aborts as `AbortedError`.
    - Redacted thinking blocks are kept in streamed results.
    - Capabilities report `output.maxTokens` for known Claude models.

### Patch Changes

- Updated dependencies [eb05b64]
    - @core-ai/core-ai@0.29.0

## 0.28.1

### Patch Changes

- 9020ca3: Add model capability support for `claude-sonnet-5-5`, `claude-fable-5-1`, and `claude-mythos-5-1`. Adaptive thinking accepts `max` effort. On `claude-fable-5-1` and `claude-mythos-5-1`, adaptive thinking is always on. These models, along with `claude-opus-5-5`, reject forced tool choice and non-default sampling parameters on every request.
    - @core-ai/core-ai@0.28.1

## 0.28.0

### Patch Changes

- @core-ai/core-ai@0.28.0

## 0.27.1

### Patch Changes

- @core-ai/core-ai@0.27.1

## 0.27.0

### Minor Changes

- e6e897b: Add model capability support for `claude-opus-5-5`. Adaptive thinking is always on, `max` effort is supported, non-default sampling parameters are rejected, and forced tool choice is rejected on every request.

### Patch Changes

- @core-ai/core-ai@0.27.0

## 0.26.0

### Patch Changes

- @core-ai/core-ai@0.26.0

## 0.25.0

### Minor Changes

- d98a0cb: Strict tool schemas are now per-tool opt-in: only tools defined with `strict: true` are sent strict. **Behavior change:** previous releases applied `strict: true` to every tool on every model — tools that do not opt in are no longer strict; set `strict: true` per tool to restore enforcement. The 20-strict-tool limit now counts only opted-in tools, models before Claude 4.5 report strict schemas as unsupported, and unknown/future model ids resolve optimistically to supported. The internal `strictToolSchemasEnabled` factory option was removed. Schema normalization (`$schema` stripped, `additionalProperties: false`, constraint keywords removed, `oneOf` rewritten to `anyOf`) now applies only to strict tools and structured-output schemas; non-strict tools are sent with their raw JSON Schema, so declared constraints such as `minimum` or `minLength` reach the model as hints instead of being dropped.

### Patch Changes

- Updated dependencies [d98a0cb]
    - @core-ai/core-ai@0.25.0

## 0.24.0

### Patch Changes

- d65aa5a: Add `ProviderQuotaExceededError` and normalize non-retryable provider billing and exhausted-credit failures.
- Updated dependencies [d65aa5a]
    - @core-ai/core-ai@0.24.0

## 0.23.0

### Minor Changes

- a4d08b7: Wrap in-band stream errors as typed provider errors and expose the Anthropic error type as `ProviderError.code`. In-band `api_error` and `timeout_error`, which arrive without an HTTP status, now become a retryable `ServiceUnavailableError`.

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

- de380ee: Reject unsupported audio user content before calling the Anthropic Messages API.
- b087061: Report chat modalities in model capabilities. Every Claude model reports `modalities.input: ['text', 'image', 'file']` and `modalities.output: ['text']`, and the adapter validates image parts against the capability before calling the API. File parts remain PDF-only at the adapter layer.

### Patch Changes

- Updated dependencies [de380ee]
- Updated dependencies [b087061]
    - @core-ai/core-ai@0.19.0

## 0.18.0

### Minor Changes

- 3197a6b: Add model capability support for `claude-opus-5`.

### Patch Changes

- @core-ai/core-ai@0.18.0

## 0.17.0

### Minor Changes

- f6a6f5b: Map Anthropic SDK failures to structured `ProviderError` subclasses in `wrapAnthropicError`, including Vertex single-level envelopes and correct rate-limit vs context discrimination.

### Patch Changes

- Updated dependencies [5a720e8]
- Updated dependencies [f6a6f5b]
    - @core-ai/core-ai@0.17.0

## 0.16.0

### Patch Changes

- @core-ai/core-ai@0.16.0

## 0.15.0

### Minor Changes

- f87ff4f: Add `@core-ai/anthropic-vertex` for Claude models on Google Vertex AI. Shares chat behavior with `@core-ai/anthropic` via `createAnthropicChatProvider`. Authenticates with Application Default Credentials or an explicit service account key.

### Patch Changes

- Updated dependencies [381fd9d]
    - @core-ai/core-ai@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [8e64097]
    - @core-ai/core-ai@0.14.0

## 0.13.1

### Patch Changes

- 8396024: Fix Anthropic adaptive and manual reasoning requests, including tool-use beta headers, token budgets, thinking block preservation, summarized output, and reasoning token usage.
    - @core-ai/core-ai@0.13.1

## 0.13.0

### Minor Changes

- 7bf38dd: Add Claude Sonnet 5 model capability handling.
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

### Minor Changes

- b077b82: Add explicit capability handling and docs for Claude Fable 5, Claude Mythos 5, Claude Opus 4.8, Claude Opus 4.7, and related adaptive-thinking effort support.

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

- b206e97: Add Anthropic prompt caching support through the `cacheControl` provider option.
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

- Updated dependencies [3b599ab]
    - @core-ai/core-ai@0.6.1

## 0.6.0

### Minor Changes

- 308a307: Namespace provider options under `anthropic` key with Zod validation. Generate options: `topK`, `stopSequences`, `betas`, `outputConfig`.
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

- b407153: Add reasoning support for Anthropic models with adaptive and manual thinking modes. Maps unified `reasoning.effort` to adaptive effort levels or manual `budget_tokens` based on model capabilities. Extracts thinking and redacted thinking blocks with signature preservation for multi-turn fidelity. Validates parameter restrictions (temperature, top_k, topP, forced toolChoice) and sends interleaved-thinking beta header when reasoning is combined with tools.

### Patch Changes

- Updated dependencies [b407153]
    - @core-ai/core-ai@0.5.0

## 0.4.0

### Minor Changes

- 9664af0: Update Anthropic usage mapping to the new nested `ChatUsage` structure and
  normalize cache accounting semantics.

    Anthropic now reports:
    - total `usage.inputTokens` as `input_tokens + cache_read_input_tokens + cache_creation_input_tokens`
    - `usage.inputTokenDetails.cacheReadTokens` from `cache_read_input_tokens`
    - `usage.inputTokenDetails.cacheWriteTokens` from `cache_creation_input_tokens`
    - `usage.outputTokenDetails.reasoningTokens` as `0`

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

### Patch Changes

- @core-ai/core-ai@0.2.0
