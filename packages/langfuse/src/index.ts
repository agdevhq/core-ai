import { startActiveObservation } from '@langfuse/tracing';
import type { LangfuseEmbedding, LangfuseGeneration } from '@langfuse/tracing';
import {
    getEmulatedToolSet,
    getToolJsonSchema,
    resolveToolDiscovery,
} from '@core-ai/core-ai';
import type {
    ChatModel,
    ChatModelMiddleware,
    ChatUsage,
    EmbedOptions,
    EmbeddingModel,
    EmbeddingModelMiddleware,
    EmbeddingUsage,
    GenerateObjectOptions,
    GenerateObjectResult,
    GenerateOptions,
    GenerateResult,
    ImageGenerateOptions,
    ImageGenerateResult,
    ImageModel,
    ImageModelMiddleware,
    ObjectStream,
    StreamObjectOptions,
    SchemaInput,
    ToolChoice,
    ToolSet,
} from '@core-ai/core-ai';

type TraceObservation = LangfuseGeneration | LangfuseEmbedding;
type ObservationAttributes = Record<string, unknown>;

export type LangfuseMiddlewareOptions = {
    recordContent?: boolean;
    /**
     * Metadata for every observation of this model, such as where it is
     * hosted. A call's own `metadata` wins on the same key.
     */
    metadata?: Record<string, unknown>;
};

function mergeMetadata(
    defaults: Record<string, unknown> | undefined,
    callMetadata: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
    if (!defaults) {
        return callMetadata;
    }

    return { ...defaults, ...callMetadata };
}

function getErrorMessage(error: unknown): string {
    if (error instanceof Error) {
        return error.message;
    }

    return String(error);
}

function compactRecord(record: ObservationAttributes): ObservationAttributes | undefined {
    const entries = Object.entries(record).filter(
        ([, value]) => value !== undefined && value !== null
    );

    if (entries.length === 0) {
        return undefined;
    }

    return Object.fromEntries(entries);
}

function createChatObservationName(model: ChatModel): string {
    return `chat ${model.modelId}`;
}

function createEmbeddingObservationName(model: EmbeddingModel): string {
    return `embeddings ${model.modelId}`;
}

function createImageObservationName(model: ImageModel): string {
    return `image_generation ${model.modelId}`;
}

function createObservationAttributes(config: {
    modelId: string;
    modelParameters?: ObservationAttributes;
    metadata?: Record<string, unknown>;
    input?: unknown;
    recordContent: boolean;
}): ObservationAttributes {
    return {
        model: config.modelId,
        ...(config.modelParameters ? { modelParameters: config.modelParameters } : {}),
        ...(config.metadata ? { metadata: config.metadata } : {}),
        ...(config.recordContent && config.input !== undefined
            ? {
                  input: config.input,
              }
            : {}),
    };
}

function serializeToolChoice(toolChoice: ToolChoice): string {
    return typeof toolChoice === 'string'
        ? toolChoice
        : JSON.stringify(toolChoice);
}

/**
 * The tools the model is offered: the caller's tools plus, with tool
 * discovery, the discovery tool and the discovered tools. A history that
 * fails discovery validation records only the caller's tools, because
 * middleware after this one may still fix it.
 */
function getDeclaredTools(
    model: ChatModel,
    options: GenerateOptions
): ToolSet | undefined {
    try {
        return getEmulatedToolSet(
            options.tools,
            resolveToolDiscovery(options, {
                capabilities: model.capabilities,
                providerId: model.provider,
                modelId: model.modelId,
            })
        );
    } catch {
        return options.tools;
    }
}

function createToolMetadata(
    model: ChatModel,
    options: GenerateOptions
): Record<string, unknown> | undefined {
    const tools = Object.values(getDeclaredTools(model, options) ?? {});
    if (tools.length === 0) {
        return undefined;
    }

    try {
        return {
            tools: tools.map((tool) => ({
                type: 'function',
                name: tool.name,
                description: tool.description,
                parameters: getToolJsonSchema(tool),
            })),
        };
    } catch {
        // Converting a schema can throw; telemetry never fails a call.
        return undefined;
    }
}

function createModelParameters(
    options: GenerateOptions | GenerateObjectOptions<SchemaInput>
): Record<string, unknown> | undefined {
    const toolChoice =
        'toolChoice' in options && options.toolChoice !== undefined
            ? serializeToolChoice(options.toolChoice)
            : undefined;

    return compactRecord({
        temperature: options.temperature,
        maxTokens: options.maxTokens,
        topP: options.topP,
        toolChoice,
    });
}

function createEmbeddingModelParameters(
    options: EmbedOptions
): Record<string, unknown> | undefined {
    return compactRecord({
        dimensions: options.dimensions,
    });
}

function createImageModelParameters(
    options: ImageGenerateOptions
): Record<string, unknown> | undefined {
    return compactRecord({
        n: options.n,
        size: options.size,
    });
}

/**
 * Langfuse prices a usage key only when the model's price definition has a key
 * with the same name, so these names follow Langfuse's managed definitions.
 * Reasoning stays inside `output`: Claude definitions don't price
 * `output_reasoning`, and every provider bills reasoning at the output rate.
 * The reasoning count goes to metadata instead, which Langfuse merges per key.
 */
function createChatUsageAttributes(usage: ChatUsage): ObservationAttributes {
    const { cacheReadTokens, cacheWriteTokens } = usage.inputTokenDetails;
    const { reasoningTokens } = usage.outputTokenDetails;

    return {
        usageDetails: {
            input: usage.inputTokens - cacheReadTokens - cacheWriteTokens,
            output: usage.outputTokens,
            input_cache_read: cacheReadTokens,
            input_cache_creation: cacheWriteTokens,
        },
        ...(reasoningTokens !== undefined
            ? { metadata: { reasoningTokens } }
            : {}),
    };
}

function createEmbeddingUsageDetails(
    usage: EmbeddingUsage | undefined
): Record<string, number> | undefined {
    if (!usage) {
        return undefined;
    }

    return {
        input: usage.inputTokens,
    };
}

function createChatOutput(result: GenerateResult): ObservationAttributes {
    return {
        parts: result.parts,
        toolCalls: result.toolCalls,
        discoveryCalls: result.discoveryCalls,
        finishReason: result.finishReason,
        ...(result.content !== null ? { content: result.content } : {}),
        ...(result.reasoning !== null ? { reasoning: result.reasoning } : {}),
    };
}

function createImageOutput(result: ImageGenerateResult): ObservationAttributes[] {
    return result.images.map((image) => ({
        hasBase64: image.base64 !== undefined,
        ...(image.url ? { url: image.url } : {}),
        ...(image.revisedPrompt ? { revisedPrompt: image.revisedPrompt } : {}),
    }));
}

function createErrorAttributes(
    error: unknown,
    recordContent: boolean
): ObservationAttributes {
    const message = getErrorMessage(error);

    return {
        level: 'ERROR',
        statusMessage: message,
        ...(recordContent
            ? {
                  output: { error: message },
              }
            : {}),
    };
}

function updateObservation(
    observation: TraceObservation,
    attributes: ObservationAttributes | undefined
): void {
    if (!attributes) {
        return;
    }

    observation.update(attributes);
}

function runGeneration<TResult>(config: {
    name: string;
    initialAttributes: ObservationAttributes;
    createSuccessAttributes: (result: TResult) => ObservationAttributes | undefined;
    recordContent: boolean;
    execute: () => Promise<TResult>;
}): Promise<TResult> {
    const { name, initialAttributes, createSuccessAttributes, recordContent, execute } =
        config;

    return startActiveObservation(
        name,
        async (observation) => {
            updateObservation(observation, initialAttributes);

            try {
                const result = await execute();
                updateObservation(observation, createSuccessAttributes(result));
                return result;
            } catch (error) {
                updateObservation(observation, createErrorAttributes(error, recordContent));
                throw error;
            }
        },
        { asType: 'generation' }
    );
}

function runEmbedding<TResult>(config: {
    name: string;
    initialAttributes: ObservationAttributes;
    createSuccessAttributes: (result: TResult) => ObservationAttributes | undefined;
    recordContent: boolean;
    execute: () => Promise<TResult>;
}): Promise<TResult> {
    const { name, initialAttributes, createSuccessAttributes, recordContent, execute } =
        config;

    return startActiveObservation(
        name,
        async (observation) => {
            updateObservation(observation, initialAttributes);

            try {
                const result = await execute();
                updateObservation(observation, createSuccessAttributes(result));
                return result;
            } catch (error) {
                updateObservation(observation, createErrorAttributes(error, recordContent));
                throw error;
            }
        },
        { asType: 'embedding' }
    );
}

/**
 * Stream events that only open or close a block, or finish the response. The
 * first event that is not one of these marks when the model started to answer:
 * a `reasoning-start` can arrive long before any reasoning text, so it does not
 * count.
 */
const NON_OUTPUT_EVENT_TYPES: ReadonlySet<string> = new Set([
    'reasoning-start',
    'reasoning-end',
    'text-start',
    'text-end',
    'finish',
]);

/**
 * Sets `completionStartTime` when the first output event arrives, so Langfuse
 * can derive time to first token and output tokens per second. Streams are
 * replayable, so this iteration does not take events from the caller.
 */
async function recordCompletionStart(
    stream: AsyncIterable<{ type: string }>,
    observation: LangfuseGeneration
): Promise<void> {
    try {
        for await (const event of stream) {
            if (!NON_OUTPUT_EVENT_TYPES.has(event.type)) {
                observation.update({ completionStartTime: new Date() });
                return;
            }
        }
    } catch {
        // The stream failed; the result handler records the error.
    }
}

function runGenerationStream<
    TStream extends AsyncIterable<{ type: string }>,
    TResult,
>(config: {
    name: string;
    initialAttributes: ObservationAttributes;
    createSuccessAttributes: (result: TResult) => ObservationAttributes | undefined;
    recordContent: boolean;
    execute: () => Promise<TStream>;
    getResult: (stream: TStream) => Promise<TResult>;
}): Promise<TStream> {
    const {
        name,
        initialAttributes,
        createSuccessAttributes,
        recordContent,
        execute,
        getResult,
    } = config;

    return startActiveObservation(
        name,
        async (observation: LangfuseGeneration) => {
            updateObservation(observation, initialAttributes);

            try {
                const stream = await execute();

                void recordCompletionStart(stream, observation);
                void getResult(stream)
                    .then((result) => {
                        updateObservation(observation, createSuccessAttributes(result));
                    })
                    .catch((error: unknown) => {
                        updateObservation(observation, createErrorAttributes(error, recordContent));
                    })
                    .finally(() => {
                        observation.end();
                    });

                return stream;
            } catch (error) {
                updateObservation(observation, createErrorAttributes(error, recordContent));
                observation.end();
                throw error;
            }
        },
        { asType: 'generation', endOnExit: false }
    );
}

export function createLangfuseMiddleware(
    options: LangfuseMiddlewareOptions = {}
): ChatModelMiddleware {
    const { recordContent = false, metadata } = options;

    return {
        generate: ({ execute, options: generateOptions, model }) =>
            runGeneration<GenerateResult>({
                name: createChatObservationName(model),
                initialAttributes: createObservationAttributes({
                    modelId: model.modelId,
                    modelParameters: createModelParameters(generateOptions),
                    metadata: mergeMetadata(
                        mergeMetadata(metadata, generateOptions.metadata),
                        recordContent
                            ? createToolMetadata(model, generateOptions)
                            : undefined
                    ),
                    input: generateOptions.messages,
                    recordContent,
                }),
                createSuccessAttributes: (result) => ({
                    ...createChatUsageAttributes(result.usage),
                    ...(recordContent
                        ? {
                              output: createChatOutput(result),
                          }
                        : {}),
                }),
                recordContent,
                execute,
            }),
        stream: ({ execute, options: generateOptions, model }) =>
            runGenerationStream<
                ReturnType<typeof execute> extends Promise<infer T> ? T : never,
                GenerateResult
            >({
                name: createChatObservationName(model),
                initialAttributes: createObservationAttributes({
                    modelId: model.modelId,
                    modelParameters: createModelParameters(generateOptions),
                    metadata: mergeMetadata(
                        mergeMetadata(metadata, generateOptions.metadata),
                        recordContent
                            ? createToolMetadata(model, generateOptions)
                            : undefined
                    ),
                    input: generateOptions.messages,
                    recordContent,
                }),
                createSuccessAttributes: (result) => ({
                    ...createChatUsageAttributes(result.usage),
                    ...(recordContent
                        ? {
                              output: createChatOutput(result),
                          }
                        : {}),
                }),
                recordContent,
                execute,
                getResult: (chatStream) => chatStream.result,
            }),
        generateObject: <TSchema extends SchemaInput>(args: {
            execute: (
                options?: GenerateObjectOptions<TSchema>
            ) => Promise<GenerateObjectResult<TSchema>>;
            options: GenerateObjectOptions<TSchema>;
            model: ChatModel;
        }) => {
            const { execute, options: generateOptions, model } = args;

            return runGeneration<GenerateObjectResult<TSchema>>({
                name: createChatObservationName(model),
                initialAttributes: createObservationAttributes({
                    modelId: model.modelId,
                    modelParameters: createModelParameters(generateOptions),
                    metadata: mergeMetadata(metadata, generateOptions.metadata),
                    input: generateOptions.messages,
                    recordContent,
                }),
                createSuccessAttributes: (result) => ({
                    ...createChatUsageAttributes(result.usage),
                    ...(recordContent
                        ? {
                              output: result.object,
                          }
                        : {}),
                }),
                recordContent,
                execute,
            });
        },
        streamObject: <TSchema extends SchemaInput>(args: {
            execute: (
                options?: StreamObjectOptions<TSchema>
            ) => Promise<ObjectStream<TSchema>>;
            options: StreamObjectOptions<TSchema>;
            model: ChatModel;
        }) => {
            const { execute, options: generateOptions, model } = args;

            return runGenerationStream<
                ReturnType<typeof execute> extends Promise<infer T> ? T : never,
                GenerateObjectResult<TSchema>
            >({
                name: createChatObservationName(model),
                initialAttributes: createObservationAttributes({
                    modelId: model.modelId,
                    modelParameters: createModelParameters(generateOptions),
                    metadata: mergeMetadata(metadata, generateOptions.metadata),
                    input: generateOptions.messages,
                    recordContent,
                }),
                createSuccessAttributes: (result) => ({
                    ...createChatUsageAttributes(result.usage),
                    ...(recordContent
                        ? {
                              output: result.object,
                          }
                        : {}),
                }),
                recordContent,
                execute,
                getResult: (objectStream) => objectStream.result,
            });
        },
    };
}

export function createLangfuseEmbeddingMiddleware(
    options: LangfuseMiddlewareOptions = {}
): EmbeddingModelMiddleware {
    const { recordContent = false, metadata } = options;

    return {
        embed: ({ execute, options: embedOptions, model }) =>
            runEmbedding<ReturnType<typeof execute> extends Promise<infer T> ? T : never>({
                name: createEmbeddingObservationName(model),
                initialAttributes: createObservationAttributes({
                    modelId: model.modelId,
                    modelParameters: createEmbeddingModelParameters(embedOptions),
                    metadata: mergeMetadata(metadata, embedOptions.metadata),
                    input: embedOptions.input,
                    recordContent,
                }),
                createSuccessAttributes: (result) =>
                    compactRecord({
                        usageDetails: createEmbeddingUsageDetails(result.usage),
                    }),
                recordContent,
                execute,
            }),
    };
}

export function createLangfuseImageMiddleware(
    options: LangfuseMiddlewareOptions = {}
): ImageModelMiddleware {
    const { recordContent = false, metadata } = options;

    return {
        generate: ({ execute, options: imageOptions, model }) =>
            runGeneration<ReturnType<typeof execute> extends Promise<infer T> ? T : never>({
                name: createImageObservationName(model),
                initialAttributes: createObservationAttributes({
                    modelId: model.modelId,
                    modelParameters: createImageModelParameters(imageOptions),
                    metadata: mergeMetadata(metadata, imageOptions.metadata),
                    input: imageOptions.prompt,
                    recordContent,
                }),
                createSuccessAttributes: (result) =>
                    recordContent
                        ? {
                              output: createImageOutput(result),
                          }
                        : undefined,
                recordContent,
                execute,
            }),
    };
}
