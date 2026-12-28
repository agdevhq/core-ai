# @core-ai/azure-openai

## 0.40.0

### Patch Changes

- @core-ai/core-ai@0.40.0
- @core-ai/openai@0.40.0

## 0.39.12

### Patch Changes

- Updated dependencies [f80ccf2]
    - @core-ai/openai@0.39.12
    - @core-ai/core-ai@0.39.12

## 0.39.11

### Patch Changes

- Updated dependencies [331ab99]
- Updated dependencies [331ab99]
    - @core-ai/core-ai@0.39.11
    - @core-ai/openai@0.39.11

## 0.39.10

### Patch Changes

- Updated dependencies [6f6dc75]
    - @core-ai/openai@0.39.10
    - @core-ai/core-ai@0.39.10

## 0.39.9

### Patch Changes

- @core-ai/core-ai@0.39.9
- @core-ai/openai@0.39.9

## 0.39.8

### Patch Changes

- Updated dependencies [c53a646]
    - @core-ai/openai@0.39.8
    - @core-ai/core-ai@0.39.8

## 0.39.7

### Patch Changes

- Updated dependencies [da3e8c9]
    - @core-ai/openai@0.39.7
    - @core-ai/core-ai@0.39.7

## 0.39.6

### Patch Changes

- @core-ai/core-ai@0.39.6
- @core-ai/openai@0.39.6

## 0.39.5

### Patch Changes

- Updated dependencies [e92a8ff]
- Updated dependencies [62cc991]
    - @core-ai/openai@0.39.5
    - @core-ai/core-ai@0.39.5

## 0.39.4

### Patch Changes

- Updated dependencies [fb06993]
    - @core-ai/openai@0.39.4
    - @core-ai/core-ai@0.39.4

## 0.39.3

### Patch Changes

- Updated dependencies [bbd0147]
    - @core-ai/openai@0.39.3
    - @core-ai/core-ai@0.39.3

## 0.39.2

### Patch Changes

- Updated dependencies [76182a3]
    - @core-ai/openai@0.39.2
    - @core-ai/core-ai@0.39.2

## 0.39.1

### Patch Changes

- @core-ai/core-ai@0.39.1
- @core-ai/openai@0.39.1

## 0.39.0

### Patch Changes

- @core-ai/core-ai@0.39.0
- @core-ai/openai@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [8043dd6]
- Updated dependencies [8043dd6]
    - @core-ai/openai@0.38.0
    - @core-ai/core-ai@0.38.0

## 0.37.0

### Patch Changes

- Updated dependencies [83344f4]
- Updated dependencies [83344f4]
    - @core-ai/core-ai@0.37.0
    - @core-ai/openai@0.37.0

## 0.36.2

### Patch Changes

- @core-ai/core-ai@0.36.2
- @core-ai/openai@0.36.2

## 0.36.1

### Patch Changes

- Updated dependencies [6ccfc5a]
    - @core-ai/openai@0.36.1
    - @core-ai/core-ai@0.36.1

## 0.36.0

### Minor Changes

- aa18a92: Support tool discovery natively on the v1 (Responses) API from GPT-5.4 on (except `gpt-5.4-nano` and `gpt-5.5-pro`), with a client-executed `tool_search` tool that keeps the prompt cache intact. The `emulateToolDiscovery` provider option under the `azure-openai` key forces emulation. The Chat Completions and classic APIs emulate discovery with ordinary function tools.

### Patch Changes

- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
    - @core-ai/openai@0.36.0
    - @core-ai/core-ai@0.36.0

## 0.35.0

### Minor Changes

- 3dd9026: Zod is no longer a peer dependency. Tool parameters and structured output schemas accept any Standard Schema with JSON Schema support or plain JSON Schema.

### Patch Changes

- Updated dependencies [8759754]
- Updated dependencies [8759754]
- Updated dependencies [3dd9026]
- Updated dependencies [3dd9026]
- Updated dependencies [3dd9026]
    - @core-ai/core-ai@0.35.0
    - @core-ai/openai@0.35.0

## 0.34.0

### Patch Changes

- @core-ai/core-ai@0.34.0
- @core-ai/openai@0.34.0

## 0.33.0

### Patch Changes

- @core-ai/core-ai@0.33.0
- @core-ai/openai@0.33.0

## 0.32.0

### Patch Changes

- Updated dependencies [fbf70a5]
    - @core-ai/core-ai@0.32.0
    - @core-ai/openai@0.32.0

## 0.31.0

### Patch Changes

- Updated dependencies [76d8ba6]
- Updated dependencies [76d8ba6]
    - @core-ai/core-ai@0.31.0
    - @core-ai/openai@0.31.0

## 0.30.0

### Patch Changes

- @core-ai/core-ai@0.30.0
- @core-ai/openai@0.30.0

## 0.29.1

### Patch Changes

- @core-ai/core-ai@0.29.1
- @core-ai/openai@0.29.1

## 0.29.0

### Patch Changes

- Updated dependencies [eb05b64]
    - @core-ai/core-ai@0.29.0
    - @core-ai/openai@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [045394f]
    - @core-ai/openai@0.28.1
    - @core-ai/core-ai@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [95bb203]
    - @core-ai/openai@0.28.0
    - @core-ai/core-ai@0.28.0

## 0.27.1

### Patch Changes

- Updated dependencies [45957a2]
    - @core-ai/openai@0.27.1
    - @core-ai/core-ai@0.27.1

## 0.27.0

### Patch Changes

- @core-ai/core-ai@0.27.0
- @core-ai/openai@0.27.0

## 0.26.0

### Minor Changes

- a62f6ec: **Breaking:** provider options are now read from `providerOptions['azure-openai']` on every API (v1 Responses, v1 Chat Completions, and classic). Options under `providerOptions.openai` are silently ignored for Azure OpenAI models — move them to the `azure-openai` key. The accepted fields are unchanged and typed via the new `AzureOpenAIResponsesGenerateProviderOptions` and `AzureOpenAIChatGenerateProviderOptions` exports.

### Patch Changes

- Updated dependencies [8d0c48a]
    - @core-ai/openai@0.26.0
    - @core-ai/core-ai@0.26.0

## 0.25.0

### Minor Changes

- d98a0cb: Support per-tool `strict: true` without provider-level gates: the `strictToolSchemasEnabled` option and the classic API-version assertion were removed. Strict tools are forwarded with normalized schemas on both the v1 and classic endpoints; classic deployments need `api-version` 2024-08-01-preview or later, and deployments without structured outputs surface Azure's own error.

### Patch Changes

- Updated dependencies [d98a0cb]
- Updated dependencies [d98a0cb]
    - @core-ai/core-ai@0.25.0
    - @core-ai/openai@0.25.0

## 0.24.0

### Patch Changes

- Updated dependencies [7792a13]
- Updated dependencies [7792a13]
- Updated dependencies [d65aa5a]
    - @core-ai/openai@0.24.0
    - @core-ai/core-ai@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [a4d08b7]
- Updated dependencies [a4d08b7]
- Updated dependencies [a4d08b7]
    - @core-ai/openai@0.23.0
    - @core-ai/core-ai@0.23.0

## 0.22.0

### Patch Changes

- Updated dependencies [717364e]
    - @core-ai/core-ai@0.22.0
    - @core-ai/openai@0.22.0

## 0.21.0

### Patch Changes

- Updated dependencies [37c890d]
    - @core-ai/core-ai@0.21.0
    - @core-ai/openai@0.21.0

## 0.20.0

### Minor Changes

- 05515dc: Store Responses encrypted reasoning under `azure-openai` instead of `openai`. Read metadata with `getProviderMetadata(..., 'azure-openai')` — the previous `'openai'` key no longer matches new Azure turns. On Azure continuation, foreign `providerMetadata.openai` ciphertext is downgraded to thinking text. Pre-fix Azure turns that still store ciphertext under `openai` look owned to first-party OpenAI and can still 400 until those parts are stripped or regenerated.

### Patch Changes

- Updated dependencies [05515dc]
- Updated dependencies [05515dc]
- Updated dependencies [7281534]
    - @core-ai/core-ai@0.20.0
    - @core-ai/openai@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [de380ee]
- Updated dependencies [de380ee]
- Updated dependencies [b087061]
- Updated dependencies [b087061]
    - @core-ai/core-ai@0.19.0
    - @core-ai/openai@0.19.0

## 0.18.0

### Patch Changes

- @core-ai/core-ai@0.18.0
- @core-ai/openai@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [5a720e8]
- Updated dependencies [15b9ba6]
- Updated dependencies [5a720e8]
- Updated dependencies [f6a6f5b]
- Updated dependencies [f6a6f5b]
    - @core-ai/core-ai@0.17.0
    - @core-ai/openai@0.17.0

## 0.16.0

### Patch Changes

- @core-ai/core-ai@0.16.0
- @core-ai/openai@0.16.0

## 0.15.0

### Minor Changes

- caebeb3: Azure OpenAI v1 uses the Responses API by default. Strict Chat Completions are available at `azure.chat.chatModel()`. Classic API access is unchanged.

### Patch Changes

- 6d4e4d8: Select `max_completion_tokens` automatically for known OpenAI model IDs used with Azure Chat Completions while keeping `max_tokens` for unknown deployment names.
- Updated dependencies [381fd9d]
- Updated dependencies [6d4e4d8]
- Updated dependencies [caebeb3]
    - @core-ai/core-ai@0.15.0
    - @core-ai/openai@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [8e64097]
    - @core-ai/core-ai@0.14.0
    - @core-ai/openai@0.14.0

## 0.13.1

### Patch Changes

- c7362c7: Bump openai SDK from 6.23.0 to 6.46.0 for GPT-5.6 API types and Responses API fixes.
- Updated dependencies [c7362c7]
    - @core-ai/openai@0.13.1
    - @core-ai/core-ai@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [7bf38dd]
- Updated dependencies [de090e2]
    - @core-ai/openai@0.13.0
    - @core-ai/core-ai@0.13.0

## 0.12.0

### Patch Changes

- @core-ai/core-ai@0.12.0
- @core-ai/openai@0.12.0

## 0.11.1

### Patch Changes

- 43d926e: Add `require` and `default` export conditions so packages resolve under CommonJS loaders such as tsx.
- Updated dependencies [43d926e]
    - @core-ai/core-ai@0.11.1
    - @core-ai/openai@0.11.1

## 0.11.0

### Minor Changes

- f1206de: Add the Azure OpenAI chat provider with v1 Chat Completions support by default, classic API fallback, live E2E adapter coverage, docs, and a runnable example.

### Patch Changes

- Updated dependencies [27601f7]
- Updated dependencies [b077b82]
- Updated dependencies [b077b82]
    - @core-ai/openai@0.11.0
    - @core-ai/core-ai@0.11.0
