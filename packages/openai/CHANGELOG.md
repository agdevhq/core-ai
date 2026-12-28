# @core-ai/openai

## 0.40.0

### Patch Changes

- @core-ai/core-ai@0.40.0

## 0.39.12

### Patch Changes

- f80ccf2: Fix reasoning efforts for `gpt-5.6-luna`. It now reports `low`, `medium`, and `high`. `minimal` is sent as `low`, because the API does not support `minimal` for this model.
    - @core-ai/core-ai@0.39.12

## 0.39.11

### Patch Changes

- 331ab99: Map `cache_write_tokens` into `usage.inputTokenDetails.cacheWriteTokens` for the Responses API and Chat Completions, including streaming usage chunks. `inputTokens` stays inclusive of cache reads and writes. Responses that omit the field still report `0`.
- Updated dependencies [331ab99]
    - @core-ai/core-ai@0.39.11

## 0.39.10

### Patch Changes

- 6f6dc75: Add model capability support for `gpt-6.2-cyber`. The model reasons by default and accepts `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `temperature` and `topP` are rejected while reasoning is enabled. Input is text only, and tool discovery is emulated. OpenAI serves the model on the Responses API only, to organizations with Daybreak Red and approval for the model; Chat Completions requests that include tools are rejected.
    - @core-ai/core-ai@0.39.10

## 0.39.9

### Patch Changes

- @core-ai/core-ai@0.39.9

## 0.39.8

### Patch Changes

- c53a646: Add model capability support for `gpt-6.3-astra-healthcare`, `gpt-6.1-terra-healthcare`, and `gpt-6-luna-healthcare`. These Healthcare configurations share the profile of GPT-6.3 Astra, GPT-6.1 Terra, and GPT-6 Luna: the models reason by default and accept `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `temperature` and `topP` are rejected while reasoning is enabled. `gpt-6.3-astra-healthcare` also accepts audio input as an inline `input_audio` data URL. OpenAI serves these configurations on the Responses API only.
    - @core-ai/core-ai@0.39.8

## 0.39.7

### Patch Changes

- da3e8c9: Add model capability support for `gpt-6.3-astra`. The model reasons by default and accepts `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `temperature` and `topP` are rejected while reasoning is enabled. Tool calling requires the Responses API; Chat Completions requests that include tools are rejected. Audio input is accepted on the Responses API as an inline `input_audio` data URL. Chat Completions does not advertise audio for this model.
    - @core-ai/core-ai@0.39.7

## 0.39.6

### Patch Changes

- @core-ai/core-ai@0.39.6

## 0.39.5

### Patch Changes

- e92a8ff: Add model capability support for `gpt-6.2-astra-healthcare` and `gpt-6-astra-healthcare`. These Healthcare configurations share the profile of GPT-6.2 Astra and GPT-6 Astra: the models reason by default and accept `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `none` is unsupported. `temperature` and `topP` are rejected while reasoning is enabled. OpenAI serves them on the Responses API only; Chat Completions requests that include tools are rejected.
- 62cc991: Add model capability support for `gpt-6.2-sol-healthcare` and `gpt-6.1-sol-healthcare`. These Healthcare configurations share the profile of GPT-6.2 Sol and GPT-6.1 Sol: the models reason by default and accept `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `none` is unsupported. `temperature` and `topP` are rejected while reasoning is enabled. OpenAI serves them on the Responses API only; Chat Completions requests that include tools are rejected.
    - @core-ai/core-ai@0.39.5

## 0.39.4

### Patch Changes

- fb06993: Honour `nativeMaxEffort` on capabilities passed to `createOpenAIProvider()` through `modelCapabilities`. Entries can set `nativeMaxEffort: true` (typed via the new exported `OpenAICompatibleModelCapabilities`) so the core `max` effort is sent as `max` instead of `xhigh` on both the Responses and Chat Completions APIs, for OpenAI-compatible endpoints whose models accept `max`. An explicit `false` sends `xhigh`. When the flag is omitted, known OpenAI model IDs keep their built-in mapping and other IDs send `xhigh`, so existing behaviour is unchanged.
    - @core-ai/core-ai@0.39.4

## 0.39.3

### Patch Changes

- bbd0147: Add model capability support for `gpt-6.2-astra`. The model reasons by default and accepts `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `none` is unsupported. `temperature` and `topP` are rejected while reasoning is enabled. Tool calling requires the Responses API; Chat Completions requests that include tools are rejected.
    - @core-ai/core-ai@0.39.3

## 0.39.2

### Patch Changes

- 76182a3: Add model capability support for `gpt-6.2-sol`. The model reasons by default and accepts `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `none` is unsupported. `temperature` and `topP` are rejected while reasoning is enabled. Tool calling requires the Responses API; Chat Completions requests that include tools are rejected.
    - @core-ai/core-ai@0.39.2

## 0.39.1

### Patch Changes

- @core-ai/core-ai@0.39.1

## 0.39.0

### Patch Changes

- @core-ai/core-ai@0.39.0

## 0.38.0

### Patch Changes

- 8043dd6: Treat the error code `service_unavailable_error` as a transient failure, so it surfaces as `ServiceUnavailableError` instead of a plain `ProviderError`.
- Updated dependencies [8043dd6]
    - @core-ai/core-ai@0.38.0

## 0.37.0

### Patch Changes

- 83344f4: Map network failures, such as a connection that drops mid-stream or a request that times out, to a retryable `ServiceUnavailableError` instead of a bare `TypeError` or an unclassified `ProviderError`. The network error code is available as `code`.
- Updated dependencies [83344f4]
    - @core-ai/core-ai@0.37.0

## 0.36.2

### Patch Changes

- @core-ai/core-ai@0.36.2

## 0.36.1

### Patch Changes

- 6ccfc5a: Add model capability support for `gpt-6.1-terra`. The model reasons by default and accepts `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `temperature` and `topP` are rejected while reasoning is enabled. Tool calling requires the Responses API; Chat Completions requests that include tools are rejected.
    - @core-ai/core-ai@0.36.1

## 0.36.0

### Minor Changes

- aa18a92: Support tool discovery natively on the Responses API from GPT-5.4 on (except `gpt-5.4-nano` and `gpt-5.5-pro`), with a client-executed `tool_search` tool: discovered tools are delivered as deferred functions in `tool_search_output` items, each output as stored, so discoveries and refreshed definitions keep the prompt cache intact (unless a refresh changes whether a name is strict, which re-renders its earlier outputs) and the model uses the newest definition of a name, and replayed calls to them carry their `namespace`. The `note` of an empty result follows the step's tool outputs as a developer message. Other models and the Chat Completions API emulate discovery with ordinary function tools. The `emulateToolDiscovery` Responses provider option forces emulation.

### Patch Changes

- aa18a92: Chat Completions streams start a tool call once its name is known, with the arguments received so far, and keep its id fixed from then on. Servers that send the name after the first chunk no longer produce a nameless `tool-call-start`, so a discovery call streams as a single `tool-discovery-call` event there too.
- aa18a92: Chat Completions responses that call tools finish with `'tool-calls'` when the API reports `stop`, as OpenAI does when `toolChoice` names a tool and some OpenAI-compatible servers do for every tool call. Streams now emit those calls' `tool-call-end` events instead of dropping them, and tool-based `generateObject` / `streamObject` report `'tool-calls'`.
- aa18a92: Chat Completions streams emit `tool-call-start` before a tool call's first `tool-call-delta`, like the other adapters. The first delta came first before.
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
    - @core-ai/core-ai@0.36.0

## 0.35.0

### Minor Changes

- 3dd9026: `generateObject()` and `streamObject()` build the strict JSON Schema response format in core-ai instead of through `openai/helpers/zod`, so the schema sent no longer depends on the installed `openai` version. It is derived from the schema's input type as JSON Schema draft 2020-12, where it was draft-07 from Zod's output type: it omits `$schema` and Zod's implicit safe-integer bounds, uses `$defs`, and gives piped fields their input type. Expect one prompt cache miss per schema after upgrading. A key whose `type` array includes `'null'` now counts as nullable, and optional keys strict mode cannot express throw a `ValidationError` that lists the path of each one. In the `json-object` structured output mode, the system message shows the schema as is, so schemas with optional keys work. Strict tools follow the same rule: optional keys that accept `null` or declare a `default` are sent as required instead of being rejected.
- 3dd9026: Tool parameters and structured output schemas accept any Standard Schema with JSON Schema support or plain JSON Schema. Zod is no longer a peer dependency; the package uses it internally to validate its own `providerOptions`.

### Patch Changes

- 8759754: Classify the image-count limit (`Exceeded maximum number of images (50) allowed in the request.` and `Too many images in request: 20, maximum allowed: 10.`) as `ImageCountExceededError` instead of a generic `ProviderError`.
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

- 045394f: Add model capability support for `gpt-6.1-sol`. The model reasons by default and accepts `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `none` is unsupported. `temperature` and `topP` are rejected while reasoning is enabled. Tool calling requires the Responses API; Chat Completions requests that include tools are rejected.
    - @core-ai/core-ai@0.28.1

## 0.28.0

### Minor Changes

- 95bb203: **Breaking:** `gpt-6-sol` and `gpt-6-luna` report Chat Completions function calling as `supported`, matching GPT-5.6. Tool requests are forwarded as given. Omitting `reasoning` no longer sets `reasoning_effort` to `none`, and combining tools with `reasoning` is no longer rejected.

### Patch Changes

- @core-ai/core-ai@0.28.0

## 0.27.1

### Patch Changes

- 45957a2: Add model capability support for `gpt-6-astra`, `gpt-6-sol`, and `gpt-6-luna`. These models reason by default and accept `low` through `max` effort, with `max` sent as `max` and `minimal` clamped to `low`. `temperature` and `topP` are rejected while reasoning is enabled. Chat Completions tool calling is unsupported on Astra; Sol and Luna accept it only when reasoning is disabled.
    - @core-ai/core-ai@0.27.1

## 0.27.0

### Patch Changes

- @core-ai/core-ai@0.27.0

## 0.26.0

### Minor Changes

- 8d0c48a: Add the `reasoningTokenAccounting` compatibility option and the `promptCacheKey` provider option. Encrypted reasoning is now requested for always-on reasoning models, and the Responses API no longer sends a reasoning effort to models without configurable efforts.

    **Breaking:** `createOpenAIProvider` always reads provider options from `providerOptions[providerId]`, on both the Responses and Chat Completions APIs. The `providerOptionsKey` factory option is removed, and the Responses API no longer falls back to `providerOptions.openai` for other provider ids. Use the new `responsesProviderOptionsSchema` factory option to validate a wrapper's Responses options.

### Patch Changes

- @core-ai/core-ai@0.26.0

## 0.25.0

### Minor Changes

- d98a0cb: Support per-tool `strict: true` on the Responses and Chat Completions APIs. Strict tools are validated against the strict-capable schema contract and sent with a normalized schema (`$schema` stripped, `additionalProperties: false` added, `oneOf` rewritten to `anyOf`); non-strict tools keep the raw schema and are sent to the Responses API with an explicit `strict: false` so the API does not auto-strict them. Models that predate Structured Outputs (`gpt-4o-2024-05-13`, GPT-4 Turbo, GPT-3.5 Turbo) report strict schemas as unsupported through both APIs; fine-tuned `ft:<base>:...` models inherit their base model's capabilities; other unknown model ids report strict schemas as supported and forward strict tools optimistically. The `strictToolSchemas`, `strictToolSchemasUnsupportedReason/Details`, and `disableParallelToolCallsWithStrictTools` factory options were removed.

### Patch Changes

- Updated dependencies [d98a0cb]
    - @core-ai/core-ai@0.25.0

## 0.24.0

### Minor Changes

- 7792a13: Raise Responses API failures (`error` / `response.failed` stream events, and generate `status: 'failed'`) as provider errors instead of a successful result with `finishReason: 'unknown'`, so in-band failures such as `server_error` or `rate_limit_exceeded` reach the typed error classes. `response.incomplete` now ends the stream with the reported finish reason (`length` / `content-filter`) and usage.

### Patch Changes

- 7792a13: Map in-band Azure `no_capacity` stream errors to `ModelOverloadedError`, matching HTTP 429 `NoCapacity`.
- d65aa5a: Add `ProviderQuotaExceededError` and normalize non-retryable provider billing and exhausted-credit failures.
- Updated dependencies [d65aa5a]
    - @core-ai/core-ai@0.24.0

## 0.23.0

### Minor Changes

- a4d08b7: Wrap in-band stream errors as typed provider errors and expose the OpenAI error `code` (including `insufficient_quota` and `credit_balance_exhausted`) on the thrown instance.

### Patch Changes

- a4d08b7: Classify Azure OpenAI context-window responses without a machine-readable error code as `ContextLengthExceededError`.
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

- 05515dc: Namespace Responses API encrypted reasoning under each wrapper's `providerId` instead of always using `openai`. Foreign namespaces (e.g. `azure-openai`) downgrade to thinking text; same-namespace ciphertext still round-trips.

### Patch Changes

- Updated dependencies [05515dc]
- Updated dependencies [7281534]
    - @core-ai/core-ai@0.20.0

## 0.19.0

### Minor Changes

- de380ee: Accept WAV and MP3 audio input on supported Chat Completions audio models while keeping the Responses API and unknown models audio-unsupported.
- b087061: Report chat modalities per model. GPT-4 / GPT-5 families, `o1`, `o3`, `o3-pro`, and `o4-mini` advertise `modalities.input: ['text', 'image', 'file']`; `gpt-3.5-turbo`, `o1-mini`, and `o3-mini` are text-only. Unknown model IDs stay multimodal capable. Both the Responses and Chat Completions adapters reject images for text-only models before calling the API. `modalities.output` is `['text']` for all chat models.

    The Responses adapter now resolves capabilities and the provider id from the chat model instead of always reading the first-party OpenAI registry. Providers built on `createOpenAIProvider` (such as `@core-ai/azure-openai`) therefore validate against their own capability registry and tag `ValidationError.provider` with their own id.

### Patch Changes

- Updated dependencies [de380ee]
- Updated dependencies [b087061]
    - @core-ai/core-ai@0.19.0

## 0.18.0

### Patch Changes

- @core-ai/core-ai@0.18.0

## 0.17.0

### Minor Changes

- 5a720e8: Add native reasoning round trips, JSON object structured output, capability-driven request validation, provider-specific option namespaces, and support for overriding model capabilities through a shared registry. The structured output mode is now named `json-schema` instead of `native`.
- f6a6f5b: Map OpenAI / Azure / OpenAI-compatible SDK failures to structured `ProviderError` subclasses in `wrapOpenAIError`, including non-retryable `insufficient_quota` and Azure `NoCapacity` overload.

### Patch Changes

- 15b9ba6: Convert historical reasoning to assistant text for OpenAI models that do not support reasoning input.
- Updated dependencies [5a720e8]
- Updated dependencies [f6a6f5b]
    - @core-ai/core-ai@0.17.0

## 0.16.0

### Patch Changes

- @core-ai/core-ai@0.16.0

## 0.15.0

### Minor Changes

- caebeb3: Root `createOpenAI()` uses the Responses API by default. Strict Chat Completions are available at `openai.chat.chatModel()`. Object generation prefers native strict JSON Schema output. The shared provider factory now exposes compatibility options for reasoning extraction and structured output transport.

### Patch Changes

- 6d4e4d8: Map `maxTokens` to `max_completion_tokens` for known GPT-5 and o-series models when using strict Chat Completions. Unknown model IDs keep the broadly compatible `max_tokens` parameter.
- Updated dependencies [381fd9d]
    - @core-ai/core-ai@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [8e64097]
    - @core-ai/core-ai@0.14.0

## 0.13.1

### Patch Changes

- c7362c7: Bump openai SDK from 6.23.0 to 6.46.0 for GPT-5.6 API types and Responses API fixes.
    - @core-ai/core-ai@0.13.1

## 0.13.0

### Minor Changes

- 7bf38dd: Add GPT-5.6 Sol, Terra, and Luna model capability handling.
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

- 27601f7: Add `@core-ai/omnifact` provider for the Omnifact API Gateway with a default production base URL. Export `createOpenAICompatChatModel` from `@core-ai/openai/compat` and allow a custom provider id in the compat chat layer.
- b077b82: Add explicit capability handling and docs for recent OpenAI models including GPT-5.5, GPT-5.4 mini/nano, GPT-5.3 Codex, GPT-5 Pro, o3-pro, and GPT Image 2.

### Patch Changes

- Updated dependencies [b077b82]
    - @core-ai/core-ai@0.11.0

## 0.10.3

### Patch Changes

- 261305a: Preserve spacing between OpenAI reasoning summary parts.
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

- 5b66e51: Refactor OpenAI structured output, provider factory wiring, option parsing, and reasoning transition handling without changing public behavior.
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

- ccca3e9: Add model capability support for gpt-5.4 and gpt-5.4-pro.
- 2889c04: Refactor OpenAI chat adapter internals to reduce duplicated stream and part-aggregation logic, and consistently report `finishReason: 'tool-calls'` when a function call is emitted from the stream.
- Updated dependencies [3b599ab]
    - @core-ai/core-ai@0.6.1

## 0.6.0

### Minor Changes

- dbe063d: Migrate `@core-ai/openai` default chat models to the OpenAI Responses API and add a `@core-ai/openai/compat` entrypoint for Chat Completions compatibility. This also adds dedicated OpenAI compat E2E coverage and provider-targeted E2E scripts.
- 308a307: Namespace provider options under `openai` key with Zod validation. Responses API generate options: `store`, `serviceTier`, `include`, `parallelToolCalls`, `user`. Compat (Chat Completions) adds `stopSequences`, `frequencyPenalty`, `presencePenalty`, `seed`. Embed options: `encodingFormat`, `user`. Image options: `background`, `moderation`, `outputCompression`, `outputFormat`, `quality`, `responseFormat`, `style`, `user`.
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

- b407153: Add reasoning support for OpenAI models (Chat Completions API). Maps unified `reasoning.effort` to `reasoning_effort` with model-aware clamping. Extracts reasoning content from responses and streams. Validates parameter restrictions for GPT-5.1+ models (temperature/topP incompatible with reasoning). Adds model capability registry for effort range and parameter restriction detection.

### Patch Changes

- Updated dependencies [b407153]
    - @core-ai/core-ai@0.5.0

## 0.4.0

### Minor Changes

- 9664af0: Update OpenAI usage mapping to the new nested `ChatUsage` structure.

    OpenAI responses now map cache and reasoning metrics into:
    - `usage.inputTokenDetails.cacheReadTokens` from `prompt_tokens_details.cached_tokens`
    - `usage.outputTokenDetails.reasoningTokens` from `completion_tokens_details.reasoning_tokens`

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
