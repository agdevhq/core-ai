# @core-ai/google-vertex

## 0.40.0

### Patch Changes

- Updated dependencies [fbe128b]
    - @core-ai/google-genai@0.40.0
    - @core-ai/core-ai@0.40.0

## 0.39.12

### Patch Changes

- @core-ai/core-ai@0.39.12
- @core-ai/google-genai@0.39.12

## 0.39.11

### Patch Changes

- Updated dependencies [331ab99]
    - @core-ai/core-ai@0.39.11
    - @core-ai/google-genai@0.39.11

## 0.39.10

### Patch Changes

- @core-ai/core-ai@0.39.10
- @core-ai/google-genai@0.39.10

## 0.39.9

### Patch Changes

- Updated dependencies [4eb435b]
    - @core-ai/google-genai@0.39.9
    - @core-ai/core-ai@0.39.9

## 0.39.8

### Patch Changes

- @core-ai/core-ai@0.39.8
- @core-ai/google-genai@0.39.8

## 0.39.7

### Patch Changes

- @core-ai/core-ai@0.39.7
- @core-ai/google-genai@0.39.7

## 0.39.6

### Patch Changes

- @core-ai/core-ai@0.39.6
- @core-ai/google-genai@0.39.6

## 0.39.5

### Patch Changes

- Updated dependencies [ce1f51c]
    - @core-ai/google-genai@0.39.5
    - @core-ai/core-ai@0.39.5

## 0.39.4

### Patch Changes

- @core-ai/core-ai@0.39.4
- @core-ai/google-genai@0.39.4

## 0.39.3

### Patch Changes

- Updated dependencies [5370150]
    - @core-ai/google-genai@0.39.3
    - @core-ai/core-ai@0.39.3

## 0.39.2

### Patch Changes

- @core-ai/core-ai@0.39.2
- @core-ai/google-genai@0.39.2

## 0.39.1

### Patch Changes

- Updated dependencies [a001fe2]
    - @core-ai/google-genai@0.39.1
    - @core-ai/core-ai@0.39.1

## 0.39.0

### Patch Changes

- Updated dependencies [50d0007]
    - @core-ai/google-genai@0.39.0
    - @core-ai/core-ai@0.39.0

## 0.38.0

### Minor Changes

- 8043dd6: Turn on the request retries of the Google SDK: a request that fails with a rate limit, overload or 5xx before the response starts is retried up to 2 times. The SDK does not retry network failures in Node.js. Applies to all requests of a client that core-ai creates. A supplied `client` keeps its own settings.

### Patch Changes

- Updated dependencies [8043dd6]
- Updated dependencies [8043dd6]
    - @core-ai/google-genai@0.38.0
    - @core-ai/core-ai@0.38.0

## 0.37.0

### Patch Changes

- Updated dependencies [83344f4]
- Updated dependencies [83344f4]
    - @core-ai/core-ai@0.37.0
    - @core-ai/google-genai@0.37.0

## 0.36.2

### Patch Changes

- @core-ai/core-ai@0.36.2
- @core-ai/google-genai@0.36.2

## 0.36.1

### Patch Changes

- @core-ai/core-ai@0.36.1
- @core-ai/google-genai@0.36.1

## 0.36.0

### Minor Changes

- aa18a92: Support tool discovery by emulation: the discovery tool and discovered tools are declared as ordinary function tools.

### Patch Changes

- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
- Updated dependencies [aa18a92]
    - @core-ai/google-genai@0.36.0
    - @core-ai/core-ai@0.36.0

## 0.35.0

### Minor Changes

- 3dd9026: Zod is no longer a peer dependency. Tool parameters and structured output schemas accept any Standard Schema with JSON Schema support or plain JSON Schema.

### Patch Changes

- Updated dependencies [8759754]
- Updated dependencies [8759754]
- Updated dependencies [3dd9026]
- Updated dependencies [3dd9026]
    - @core-ai/google-genai@0.35.0
    - @core-ai/core-ai@0.35.0

## 0.34.0

### Minor Changes

- 44e040f: Remove Imagen support. Google retired Imagen on Vertex AI, so `imageModel()` now uses Gemini native image generation for every model id. `GoogleVertexImageProviderOptions` now accepts `aspectRatio`, `imageSize`, and `seed`; the Imagen-only options are rejected.
- 40aa23c: Upgrade `@google/genai` to 2.x. Vertex locations `us` and `eu` now route to their multi-region hosts (`https://aiplatform.us.rep.googleapis.com/` and `https://aiplatform.eu.rep.googleapis.com/`), which serve `gemini-4-argon`. A `client` passed to `createGoogleVertex` must come from `@google/genai` 2.x.

### Patch Changes

- Updated dependencies [40aa23c]
- Updated dependencies [44e040f]
- Updated dependencies [40aa23c]
    - @core-ai/google-genai@0.34.0
    - @core-ai/core-ai@0.34.0

## 0.33.0

### Patch Changes

- @core-ai/core-ai@0.33.0
- @core-ai/google-genai@0.33.0

## 0.32.0

### Patch Changes

- Updated dependencies [fbf70a5]
    - @core-ai/core-ai@0.32.0
    - @core-ai/google-genai@0.32.0

## 0.31.0

### Minor Changes

- 76d8ba6: **Breaking:** models report `systemPlacement: 'leading'`, and a system message after the first non-system message now throws `UnsupportedSystemMessagePlacementError` instead of being merged into `systemInstruction`.

### Patch Changes

- Updated dependencies [76d8ba6]
- Updated dependencies [76d8ba6]
    - @core-ai/core-ai@0.31.0
    - @core-ai/google-genai@0.31.0

## 0.30.0

### Minor Changes

- 788e618: **Breaking:** provider options for chat, embedding, and image models are now read from `providerOptions['google-vertex']` instead of `providerOptions.google`, matching the provider id. Options under the `google` key are now ignored — move them to `'google-vertex'` (same fields). The `'google-vertex'` key is typed on `GenerateProviderOptions`, `EmbedProviderOptions`, and `ImageProviderOptions`, and `GoogleVertexGenerateProviderOptions`, `GoogleVertexEmbedProviderOptions`, and `GoogleVertexImageProviderOptions` are exported.

### Patch Changes

- Updated dependencies [c234edc]
- Updated dependencies [788e618]
    - @core-ai/google-genai@0.30.0
    - @core-ai/core-ai@0.30.0

## 0.29.1

### Patch Changes

- Updated dependencies [8080346]
    - @core-ai/google-genai@0.29.1
    - @core-ai/core-ai@0.29.1

## 0.29.0

### Minor Changes

- eb05b64: Re-export `GoogleThinkingBudgetRange`. Vertex-hosted Gemini 2.5 models use
  their documented thinking budget ranges, and an explicit `maxTokens` at or
  below the thinking budget throws `ValidationError`.

### Patch Changes

- Updated dependencies [eb05b64]
- Updated dependencies [eb05b64]
    - @core-ai/google-genai@0.29.0
    - @core-ai/core-ai@0.29.0

## 0.28.1

### Patch Changes

- @core-ai/core-ai@0.28.1
- @core-ai/google-genai@0.28.1

## 0.28.0

### Patch Changes

- @core-ai/core-ai@0.28.0
- @core-ai/google-genai@0.28.0

## 0.27.1

### Patch Changes

- @core-ai/core-ai@0.27.1
- @core-ai/google-genai@0.27.1

## 0.27.0

### Patch Changes

- @core-ai/core-ai@0.27.0
- @core-ai/google-genai@0.27.0

## 0.26.0

### Patch Changes

- @core-ai/core-ai@0.26.0
- @core-ai/google-genai@0.26.0

## 0.25.0

### Patch Changes

- d98a0cb: Report per-tool strict schemas as unsupported in model capabilities; a tool with `strict: true` throws `ToolSchemaStrictnessError` before any provider I/O.
- Updated dependencies [d98a0cb]
- Updated dependencies [d98a0cb]
    - @core-ai/core-ai@0.25.0
    - @core-ai/google-genai@0.25.0

## 0.24.0

### Patch Changes

- Updated dependencies [5524a95]
- Updated dependencies [d65aa5a]
    - @core-ai/google-genai@0.24.0
    - @core-ai/core-ai@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [a4d08b7]
- Updated dependencies [a4d08b7]
    - @core-ai/google-genai@0.23.0
    - @core-ai/core-ai@0.23.0

## 0.22.0

### Patch Changes

- Updated dependencies [717364e]
    - @core-ai/core-ai@0.22.0
    - @core-ai/google-genai@0.22.0

## 0.21.0

### Patch Changes

- Updated dependencies [37c890d]
    - @core-ai/core-ai@0.21.0
    - @core-ai/google-genai@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [05515dc]
- Updated dependencies [7281534]
- Updated dependencies [7281534]
    - @core-ai/core-ai@0.20.0
    - @core-ai/google-genai@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [de380ee]
- Updated dependencies [de380ee]
- Updated dependencies [b087061]
- Updated dependencies [b087061]
    - @core-ai/core-ai@0.19.0
    - @core-ai/google-genai@0.19.0

## 0.18.0

### Patch Changes

- @core-ai/core-ai@0.18.0
- @core-ai/google-genai@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [5a720e8]
- Updated dependencies [5a720e8]
- Updated dependencies [f6a6f5b]
- Updated dependencies [f6a6f5b]
    - @core-ai/core-ai@0.17.0
    - @core-ai/google-genai@0.17.0

## 0.16.0

### Patch Changes

- @core-ai/core-ai@0.16.0
- @core-ai/google-genai@0.16.0

## 0.15.0

### Minor Changes

- f579bcb: Add `@core-ai/google-vertex` for Gemini, embedding, and Imagen models on Google Vertex AI with Application Default Credentials or explicit service-account authentication.

### Patch Changes

- Updated dependencies [f579bcb]
- Updated dependencies [f579bcb]
- Updated dependencies [381fd9d]
    - @core-ai/google-genai@0.15.0
    - @core-ai/core-ai@0.15.0
