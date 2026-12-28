# @core-ai/anthropic-vertex

## 0.40.0

### Patch Changes

- @core-ai/core-ai@0.40.0
- @core-ai/anthropic@0.40.0

## 0.39.12

### Patch Changes

- @core-ai/core-ai@0.39.12
- @core-ai/anthropic@0.39.12

## 0.39.11

### Patch Changes

- Updated dependencies [331ab99]
    - @core-ai/core-ai@0.39.11
    - @core-ai/anthropic@0.39.11

## 0.39.10

### Patch Changes

- Updated dependencies [5785305]
    - @core-ai/anthropic@0.39.10
    - @core-ai/core-ai@0.39.10

## 0.39.9

### Patch Changes

- @core-ai/core-ai@0.39.9
- @core-ai/anthropic@0.39.9

## 0.39.8

### Patch Changes

- @core-ai/core-ai@0.39.8
- @core-ai/anthropic@0.39.8

## 0.39.7

### Patch Changes

- @core-ai/core-ai@0.39.7
- @core-ai/anthropic@0.39.7

## 0.39.6

### Patch Changes

- @core-ai/core-ai@0.39.6
- @core-ai/anthropic@0.39.6

## 0.39.5

### Patch Changes

- @core-ai/core-ai@0.39.5
- @core-ai/anthropic@0.39.5

## 0.39.4

### Patch Changes

- @core-ai/core-ai@0.39.4
- @core-ai/anthropic@0.39.4

## 0.39.3

### Patch Changes

- @core-ai/core-ai@0.39.3
- @core-ai/anthropic@0.39.3

## 0.39.2

### Patch Changes

- @core-ai/core-ai@0.39.2
- @core-ai/anthropic@0.39.2

## 0.39.1

### Patch Changes

- Updated dependencies [a001fe2]
    - @core-ai/anthropic@0.39.1
    - @core-ai/core-ai@0.39.1

## 0.39.0

### Patch Changes

- @core-ai/core-ai@0.39.0
- @core-ai/anthropic@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [8043dd6]
    - @core-ai/core-ai@0.38.0
    - @core-ai/anthropic@0.38.0

## 0.37.0

### Patch Changes

- Updated dependencies [83344f4]
- Updated dependencies [83344f4]
    - @core-ai/anthropic@0.37.0
    - @core-ai/core-ai@0.37.0

## 0.36.2

### Patch Changes

- Updated dependencies [52f79bd]
    - @core-ai/anthropic@0.36.2
    - @core-ai/core-ai@0.36.2

## 0.36.1

### Patch Changes

- @core-ai/core-ai@0.36.1
- @core-ai/anthropic@0.36.1

## 0.36.0

### Minor Changes

- aa18a92: Strict-capable Claude models report `maxUnionParameters: 16`, so strict tools with more than 16 union-typed parameters in total, nullable keys included, throw `ToolSchemaStrictnessError` locally instead of failing with a provider error.
- aa18a92: Support tool discovery natively on Claude 4.5 models and later: discovered tools are declared with `defer_loading` and loaded by `tool_reference` blocks, which keeps the prompt cache intact. Older models emulate discovery with ordinary tools. The `emulateToolDiscovery` provider option under the `anthropic-vertex` key forces emulation.
- aa18a92: Discovery results accept `cacheControl` under the `anthropic-vertex` key (the new `AnthropicVertexToolDiscoveryResultMessageProviderOptions` type), natively and emulated, so a step that ends with a discovery result can carry an explicit cache breakpoint.

### Patch Changes

- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
    - @core-ai/core-ai@0.36.0
    - @core-ai/anthropic@0.36.0

## 0.35.0

### Minor Changes

- 3dd9026: Zod is no longer a peer dependency. Tool parameters and structured output schemas accept any Standard Schema with JSON Schema support or plain JSON Schema.

### Patch Changes

- Updated dependencies [8759754]
- Updated dependencies [8759754]
- Updated dependencies [3dd9026]
- Updated dependencies [3dd9026]
- Updated dependencies [3dd9026]
    - @core-ai/anthropic@0.35.0
    - @core-ai/core-ai@0.35.0

## 0.34.0

### Patch Changes

- @core-ai/core-ai@0.34.0
- @core-ai/anthropic@0.34.0

## 0.33.0

### Patch Changes

- @core-ai/core-ai@0.33.0
- @core-ai/anthropic@0.33.0

## 0.32.0

### Minor Changes

- fbf70a5: User and tool result messages accept options under the `anthropic-vertex` key, including per-message `cacheControl` for cache breakpoints with their own TTL.

### Patch Changes

- 61df45c: Improve prompt-cache hit rates on Vertex AI multi-region (`eu`, `us`) and `global` endpoints, which were observed to route requests by the leading bytes of the body. Request bodies now start with `tools`, `system` and `messages`, the order Anthropic caches them in, with per-request settings after them. Before, every body started with the conversation, so extended requests were often routed to a region without the cache entry and rewrote the whole prefix.
- Updated dependencies [61df45c]
- Updated dependencies [fbf70a5]
- Updated dependencies [fbf70a5]
    - @core-ai/anthropic@0.32.0
    - @core-ai/core-ai@0.32.0

## 0.31.0

### Minor Changes

- 76d8ba6: System messages accept options under the `anthropic-vertex` key, including per-message `cacheControl` for cache breakpoints with their own TTL. Models from Claude Opus 4.8, Sonnet 5, and Haiku 5.5 on accept a system message directly after a user or tool message; earlier models accept system messages only at the start of the conversation.

### Patch Changes

- Updated dependencies [76d8ba6]
- Updated dependencies [76d8ba6]
- Updated dependencies [76d8ba6]
    - @core-ai/anthropic@0.31.0
    - @core-ai/core-ai@0.31.0

## 0.30.0

### Minor Changes

- 8f72823: **Breaking:** provider options for Vertex-hosted Claude models are now read from `providerOptions['anthropic-vertex']` instead of `providerOptions.anthropic`, matching the provider id. Options under the `anthropic` key are now ignored — move them to `'anthropic-vertex'` (same fields). The `'anthropic-vertex'` key is typed on `GenerateProviderOptions`, and `AnthropicVertexGenerateProviderOptions` is exported.

### Patch Changes

- Updated dependencies [8f72823]
- Updated dependencies [265f1ff]
    - @core-ai/anthropic@0.30.0
    - @core-ai/core-ai@0.30.0

## 0.29.1

### Patch Changes

- Updated dependencies [842a0d4]
    - @core-ai/anthropic@0.29.1
    - @core-ai/core-ai@0.29.1

## 0.29.0

### Minor Changes

- eb05b64: **Breaking:** `defaultMaxTokens` no longer defaults to 4,096. Requests that omit
  `maxTokens` use the model's output ceiling, and `generate()` streams
  internally. Manual thinking budgets throw `ValidationError` when `maxTokens`
  cannot hold them instead of being shrunk.

### Patch Changes

- Updated dependencies [eb05b64]
- Updated dependencies [eb05b64]
    - @core-ai/anthropic@0.29.0
    - @core-ai/core-ai@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [9020ca3]
    - @core-ai/anthropic@0.28.1
    - @core-ai/core-ai@0.28.1

## 0.28.0

### Patch Changes

- @core-ai/core-ai@0.28.0
- @core-ai/anthropic@0.28.0

## 0.27.1

### Patch Changes

- @core-ai/core-ai@0.27.1
- @core-ai/anthropic@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [e6e897b]
    - @core-ai/anthropic@0.27.0
    - @core-ai/core-ai@0.27.0

## 0.26.0

### Patch Changes

- @core-ai/core-ai@0.26.0
- @core-ai/anthropic@0.26.0

## 0.25.0

### Minor Changes

- d98a0cb: **Breaking:** the `useStrictToolSchemas` option was removed without a replacement. Strict tool schemas are now per-tool opt-in (`defineTool({ strict: true })`) and follow the model's capabilities. Note that Vertex AI only accepts strict tools when the GCP organization policy `constraints/vertexai.allowedPartnerModelFeatures` allows the `structured_outputs` feature — without it, Vertex rejects the request with an org-policy violation error.

### Patch Changes

- Updated dependencies [d98a0cb]
- Updated dependencies [d98a0cb]
    - @core-ai/anthropic@0.25.0
    - @core-ai/core-ai@0.25.0

## 0.24.0

### Patch Changes

- Updated dependencies [d65aa5a]
    - @core-ai/core-ai@0.24.0
    - @core-ai/anthropic@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [a4d08b7]
- Updated dependencies [a4d08b7]
    - @core-ai/anthropic@0.23.0
    - @core-ai/core-ai@0.23.0

## 0.22.0

### Patch Changes

- Updated dependencies [717364e]
    - @core-ai/core-ai@0.22.0
    - @core-ai/anthropic@0.22.0

## 0.21.0

### Patch Changes

- Updated dependencies [37c890d]
    - @core-ai/core-ai@0.21.0
    - @core-ai/anthropic@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [05515dc]
- Updated dependencies [7281534]
    - @core-ai/core-ai@0.20.0
    - @core-ai/anthropic@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [de380ee]
- Updated dependencies [de380ee]
- Updated dependencies [b087061]
- Updated dependencies [b087061]
    - @core-ai/anthropic@0.19.0
    - @core-ai/core-ai@0.19.0

## 0.18.0

### Patch Changes

- Updated dependencies [3197a6b]
    - @core-ai/anthropic@0.18.0
    - @core-ai/core-ai@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [5a720e8]
- Updated dependencies [f6a6f5b]
- Updated dependencies [f6a6f5b]
    - @core-ai/core-ai@0.17.0
    - @core-ai/anthropic@0.17.0

## 0.16.0

### Patch Changes

- @core-ai/core-ai@0.16.0
- @core-ai/anthropic@0.16.0

## 0.15.0

### Minor Changes

- f87ff4f: Add `@core-ai/anthropic-vertex` for Claude models on Google Vertex AI. Shares chat behavior with `@core-ai/anthropic` via `createAnthropicChatProvider`. Authenticates with Application Default Credentials or an explicit service account key.
- 381fd9d: Allow Anthropic Vertex users to disable strict tool schemas with the `useStrictToolSchemas` provider option.

### Patch Changes

- Updated dependencies [f87ff4f]
- Updated dependencies [381fd9d]
    - @core-ai/anthropic@0.15.0
    - @core-ai/core-ai@0.15.0
