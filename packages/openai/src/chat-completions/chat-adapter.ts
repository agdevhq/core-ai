import type {
    ChatCompletion,
    ChatCompletionChunk,
    ChatCompletionContentPart,
    ChatCompletionAssistantMessageParam,
    ChatCompletionMessageFunctionToolCall,
    ChatCompletionMessageParam,
} from 'openai/resources/chat/completions/completions';
import type {
    AssistantContentPart,
    EmulatedMessage,
    FinishReason,
    GenerateOptions,
    GenerateResult,
    Message,
    StreamEvent,
    ToolCall,
    UserContentPart,
} from '@core-ai/core-ai';
import {
    clampReasoningEffort,
    emulateToolDiscoveryMessages,
    getEmulatedToolSet,
    getProviderMetadata,
    resolveToolDiscovery,
    UnsupportedInputModalityError,
    ValidationError,
    validateMessages,
} from '@core-ai/core-ai';
import {
    getOpenAIModelCapabilities,
    toOpenAIChatCompletionsCapabilities,
    type OpenAIChatCompletionsCapabilities,
    type OpenAICompatibleModelCapabilities,
    toOpenAIReasoningEffort,
} from '../model-capabilities.ts';
import { convertToolChoice, convertTools } from '../shared/tools.ts';
import type { OpenAIResolvedReasoningCompatibilityOptions } from '../shared/compatibility-options.ts';
import type { OpenAIRequestOptions } from '../shared/structured-output.ts';
import {
    normalizeOutputTokens,
    type OpenAIReasoningTokenAccounting,
} from '../shared/usage.ts';
import {
    safeParseJsonObject,
    validateOpenAIReasoningConfig,
    validateReasoningConfig,
} from '../shared/utils.ts';
import {
    parseOpenAIChatGenerateProviderOptions,
    type OpenAIChatGenerateProviderOptions,
    type OpenAIChatGenerateProviderOptionsConfig,
} from '../provider-options.ts';
import { extractCompatibleReasoningText } from './compatibility.ts';

export type OpenAIChatCompletionsAdapterOptions = {
    capabilities?: OpenAICompatibleModelCapabilities;
    compatibility?: boolean;
    maxTokensParameter?: OpenAIChatCompletionsCapabilities['maxTokensParameter'];
    providerId?: string;
    providerOptions?: OpenAIChatGenerateProviderOptionsConfig;
    reasoning?: OpenAIResolvedReasoningCompatibilityOptions;
    reasoningTokenAccounting?: OpenAIReasoningTokenAccounting;
};

type OpenAIChatCompletionsRequestAdapterOptions =
    OpenAIChatCompletionsAdapterOptions & {
        capabilities: OpenAICompatibleModelCapabilities;
        providerId: string;
    };

export { convertToolChoice, convertTools, validateOpenAIReasoningConfig };

/**
 * Chat Completions has no deferred tool loading, so tool discovery is always
 * emulated: discovery calls become calls to the discovery tool and discovery
 * results become text tool results.
 */
export function convertMessages(
    messages: Message[],
    adapterOptions: OpenAIChatCompletionsAdapterOptions = {}
): ChatCompletionMessageParam[] {
    return emulateToolDiscoveryMessages(messages).map((message) =>
        convertMessage(message, adapterOptions)
    );
}

function convertMessage(
    message: EmulatedMessage,
    adapterOptions: OpenAIChatCompletionsAdapterOptions
): ChatCompletionMessageParam {
    if (message.role === 'system') {
        return {
            role: 'system',
            content: message.content,
        };
    }

    if (message.role === 'user') {
        return {
            role: 'user',
            content:
                typeof message.content === 'string'
                    ? message.content
                    : message.content.map((part) =>
                          convertUserContentPart(
                              part,
                              adapterOptions.providerId
                          )
                      ),
        };
    }

    if (message.role === 'assistant') {
        const nativeReasoning: string[] = [];
        const text: string[] = [];
        for (const part of message.parts) {
            if (part.type === 'text') {
                text.push(part.text);
                continue;
            }
            if (part.type !== 'reasoning' || part.text.length === 0) {
                continue;
            }

            const reasoningOptions = adapterOptions.reasoning;
            if (
                reasoningOptions &&
                getProviderMetadata(
                    part.providerMetadata,
                    reasoningOptions.providerMetadataKey
                )
            ) {
                nativeReasoning.push(part.text);
            } else {
                text.push(`<thinking>${part.text}</thinking>`);
            }
        }
        const toolCalls = message.parts.flatMap((part) =>
            part.type === 'tool-call' ? [part.toolCall] : []
        );

        const assistantMessage: ChatCompletionAssistantMessageParam = {
            role: 'assistant',
            content: text.length > 0 ? text.join('\n\n') : null,
            ...(toolCalls.length > 0
                ? {
                      tool_calls: toolCalls.map((toolCall) => ({
                          id: toolCall.id,
                          type: 'function' as const,
                          function: {
                              name: toolCall.name,
                              arguments: JSON.stringify(toolCall.arguments),
                          },
                      })),
                  }
                : {}),
        };

        if (adapterOptions.reasoning && nativeReasoning.length > 0) {
            return Object.assign(assistantMessage, {
                [adapterOptions.reasoning.requestField]:
                    nativeReasoning.join('\n\n'),
            });
        }

        return assistantMessage;
    }

    return {
        role: 'tool',
        tool_call_id: message.toolCallId,
        content: message.content,
    };
}

function convertUserContentPart(
    part: UserContentPart,
    providerId?: string
): ChatCompletionContentPart {
    if (part.type === 'text') {
        return {
            type: 'text',
            text: part.text,
        };
    }

    if (part.type === 'image') {
        const url =
            part.source.type === 'url'
                ? part.source.url
                : `data:${part.source.mediaType};base64,${part.source.data}`;

        return {
            type: 'image_url',
            image_url: {
                url,
            },
        };
    }

    if (part.type === 'audio') {
        return {
            type: 'input_audio',
            input_audio: {
                data: part.source.data,
                format: toOpenAIAudioFormat(part.source.mediaType, providerId),
            },
        };
    }

    return {
        type: 'file',
        file: {
            file_data: part.data,
            ...(part.filename ? { filename: part.filename } : {}),
        },
    };
}

const AUDIO_FORMAT_BY_MEDIA_TYPE: Readonly<Record<string, 'wav' | 'mp3'>> = {
    'audio/wav': 'wav',
    'audio/mp3': 'mp3',
    'audio/mpeg': 'mp3',
};

function toOpenAIAudioFormat(
    mediaType: string,
    providerId?: string
): 'wav' | 'mp3' {
    const format = AUDIO_FORMAT_BY_MEDIA_TYPE[mediaType.toLowerCase()];
    if (format === undefined) {
        throw new ValidationError(
            `unsupported audio media type "${mediaType}"; OpenAI Chat Completions accepts audio/wav, audio/mp3, and audio/mpeg`,
            undefined,
            providerId
        );
    }

    return format;
}

export function createGenerateRequest(
    modelId: string,
    options: GenerateOptions,
    adapterOptions: OpenAIChatCompletionsRequestAdapterOptions
) {
    return createRequest(modelId, options, false, adapterOptions);
}

export function createStreamRequest(
    modelId: string,
    options: GenerateOptions,
    adapterOptions: OpenAIChatCompletionsRequestAdapterOptions
) {
    return createRequest(modelId, options, true, adapterOptions);
}

function createRequest(
    modelId: string,
    options: OpenAIRequestOptions,
    stream: boolean,
    adapterOptions: OpenAIChatCompletionsRequestAdapterOptions
) {
    const openaiOptions = parseOpenAIChatGenerateProviderOptions(
        options.providerOptions,
        adapterOptions.providerOptions
    );
    return {
        ...createRequestBase(modelId, options, adapterOptions),
        ...(stream
            ? {
                  stream: true as const,
                  stream_options: {
                      include_usage: true,
                  },
              }
            : {}),
        ...mapOpenAIProviderOptionsToRequestFields(openaiOptions),
        ...mapResponseFormatToRequestFields(options.structuredOutputFormat),
    };
}

const CHAT_COMPLETIONS_RESPONSES_AUDIO_REJECTION =
    "OpenAI serves this model's audio input on the Responses API; use provider.chatModel()";

function validateChatCompletionsMessages(options: {
    messages: GenerateOptions['messages'];
    capabilities: OpenAICompatibleModelCapabilities;
    modelId: string;
    providerId: string;
    responsesAudioInput: boolean;
}): void {
    try {
        validateMessages({
            messages: options.messages,
            capabilities: options.capabilities,
            modelId: options.modelId,
            providerId: options.providerId,
        });
    } catch (error) {
        if (
            options.responsesAudioInput &&
            error instanceof UnsupportedInputModalityError &&
            error.unsupportedModalities.includes('audio')
        ) {
            error.message = `${error.message}. ${CHAT_COMPLETIONS_RESPONSES_AUDIO_REJECTION}`;
        }
        throw error;
    }
}

function createRequestBase(
    modelId: string,
    options: GenerateOptions,
    adapterOptions: OpenAIChatCompletionsRequestAdapterOptions
) {
    const functionCalling =
        getOpenAIModelCapabilities(modelId).chatCompletions.functionCalling;
    const tools = getEmulatedToolSet(
        options.tools,
        resolveToolDiscovery(options, {
            capabilities: adapterOptions.capabilities,
            providerId: adapterOptions.providerId,
            modelId,
            emulate: true,
        })
    );
    const usingTools = tools !== undefined && Object.keys(tools).length > 0;

    if (usingTools && functionCalling === 'unsupported') {
        throw new ValidationError(
            `${adapterOptions.providerId} model "${modelId}" does not support tool calling on Chat Completions. Use the Responses API`,
            undefined,
            adapterOptions.providerId
        );
    }

    const capabilities = toOpenAIChatCompletionsCapabilities(
        adapterOptions.capabilities
    );
    validateReasoningConfig(
        modelId,
        options,
        capabilities,
        adapterOptions.providerId
    );
    validateChatCompletionsMessages({
        messages: options.messages,
        capabilities,
        modelId,
        providerId: adapterOptions.providerId,
        responsesAudioInput:
            adapterOptions.capabilities.responsesAudioInput === true,
    });

    return {
        model: modelId,
        messages: convertMessages(options.messages, adapterOptions),
        ...(tools && usingTools
            ? {
                  tools: convertTools(tools, {
                      capabilities: adapterOptions.capabilities,
                      modelId,
                      providerId: adapterOptions.providerId,
                  }),
              }
            : {}),
        ...(options.toolChoice
            ? { tool_choice: convertToolChoice(options.toolChoice) }
            : {}),
        ...mapReasoningToRequestFields(
            modelId,
            options,
            adapterOptions.capabilities
        ),
        ...mapSamplingToRequestFields(modelId, options, adapterOptions),
    };
}

function mapSamplingToRequestFields(
    modelId: string,
    options: Pick<GenerateOptions, 'temperature' | 'maxTokens' | 'topP'>,
    adapterOptions: OpenAIChatCompletionsAdapterOptions
) {
    const maxTokensParameter =
        adapterOptions.maxTokensParameter ??
        getOpenAIModelCapabilities(modelId).chatCompletions.maxTokensParameter;

    return {
        ...(options.temperature !== undefined
            ? { temperature: options.temperature }
            : {}),
        ...(options.maxTokens !== undefined
            ? maxTokensParameter === 'max_completion_tokens'
                ? { max_completion_tokens: options.maxTokens }
                : { max_tokens: options.maxTokens }
            : {}),
        ...(options.topP !== undefined ? { top_p: options.topP } : {}),
    };
}

function mapOpenAIProviderOptionsToRequestFields(
    options: OpenAIChatGenerateProviderOptions | undefined
) {
    return {
        ...(options?.store !== undefined ? { store: options.store } : {}),
        ...(options?.serviceTier !== undefined
            ? { service_tier: options.serviceTier }
            : {}),
        ...(options?.parallelToolCalls !== undefined
            ? { parallel_tool_calls: options.parallelToolCalls }
            : {}),
        ...(options?.user !== undefined ? { user: options.user } : {}),
        ...(options?.stopSequences ? { stop: options.stopSequences } : {}),
        ...(options?.frequencyPenalty !== undefined
            ? { frequency_penalty: options.frequencyPenalty }
            : {}),
        ...(options?.presencePenalty !== undefined
            ? { presence_penalty: options.presencePenalty }
            : {}),
        ...(options?.seed !== undefined ? { seed: options.seed } : {}),
        ...(options?.promptCacheKey !== undefined
            ? { prompt_cache_key: options.promptCacheKey }
            : {}),
    };
}

function mapResponseFormatToRequestFields(
    format: OpenAIRequestOptions['structuredOutputFormat']
) {
    if (!format) {
        return {};
    }
    if (format.type === 'json_object') {
        return {
            response_format: {
                type: 'json_object' as const,
            },
        };
    }

    return {
        response_format: {
            type: 'json_schema' as const,
            json_schema: {
                name: format.name,
                ...(format.description
                    ? { description: format.description }
                    : {}),
                strict: format.strict,
                schema: format.schema,
            },
        },
    };
}

export function mapGenerateResponse(
    response: ChatCompletion,
    adapterOptions: OpenAIChatCompletionsAdapterOptions = {}
): GenerateResult {
    const firstChoice = response.choices[0];

    if (!firstChoice) {
        return {
            parts: [],
            content: null,
            reasoning: null,
            toolCalls: [],
            discoveryCalls: [],
            finishReason: 'unknown',
            usage: {
                inputTokens: 0,
                outputTokens: 0,
                inputTokenDetails: {
                    cacheReadTokens: 0,
                    cacheWriteTokens: 0,
                },
                outputTokenDetails: {},
            },
        };
    }

    const reasoningTokens =
        response.usage?.completion_tokens_details?.reasoning_tokens;
    const content = extractTextContent(firstChoice.message.content);
    const reasoning = adapterOptions.compatibility
        ? (extractCompatibleReasoningText(firstChoice.message) ?? null)
        : null;
    const toolCalls = parseToolCalls(firstChoice.message.tool_calls);
    const parts = createAssistantParts(
        reasoning,
        content,
        toolCalls,
        adapterOptions.reasoning?.providerMetadataKey
    );

    return {
        parts,
        content,
        reasoning,
        toolCalls,
        discoveryCalls: [],
        finishReason: mapFinishReason(
            firstChoice.finish_reason,
            toolCalls.length > 0
        ),
        usage: {
            inputTokens: response.usage?.prompt_tokens ?? 0,
            outputTokens: normalizeOutputTokens(
                response.usage?.completion_tokens ?? 0,
                reasoningTokens,
                adapterOptions.reasoningTokenAccounting
            ),
            inputTokenDetails: {
                cacheReadTokens:
                    response.usage?.prompt_tokens_details?.cached_tokens ?? 0,
                cacheWriteTokens:
                    response.usage?.prompt_tokens_details?.cache_write_tokens ??
                    0,
            },
            outputTokenDetails: {
                ...(reasoningTokens !== undefined ? { reasoningTokens } : {}),
            },
        },
    };
}

function parseToolCalls(
    calls:
        | ChatCompletion['choices'][number]['message']['tool_calls']
        | undefined
): ToolCall[] {
    if (!calls) {
        return [];
    }

    return calls.flatMap((toolCall) => {
        if (toolCall.type !== 'function') {
            return [];
        }

        return [mapFunctionToolCall(toolCall)];
    });
}

function mapFunctionToolCall(
    toolCall: ChatCompletionMessageFunctionToolCall
): ToolCall {
    return {
        id: toolCall.id,
        name: toolCall.function.name,
        arguments: safeParseJsonObject(toolCall.function.arguments),
    };
}

/**
 * OpenAI finishes with `stop` when `tool_choice` names a function, and so do
 * some OpenAI-compatible servers for any tool call. A choice that calls tools
 * and stops finishes with `'tool-calls'`.
 */
function mapFinishReason(
    reason: string | null,
    hasToolCalls: boolean
): FinishReason {
    if (reason === 'stop') {
        return hasToolCalls ? 'tool-calls' : 'stop';
    }
    if (reason === 'length') {
        return 'length';
    }
    if (reason === 'tool_calls' || reason === 'function_call') {
        return 'tool-calls';
    }
    if (reason === 'content_filter') {
        return 'content-filter';
    }
    return 'unknown';
}

type BufferedToolCall = {
    id: string;
    name: string;
    arguments: string;
    started: boolean;
};

function* startToolCall(toolCall: BufferedToolCall): Iterable<StreamEvent> {
    toolCall.started = true;
    yield {
        type: 'tool-call-start',
        toolCallId: toolCall.id,
        toolName: toolCall.name,
    };
    if (toolCall.arguments) {
        yield {
            type: 'tool-call-delta',
            toolCallId: toolCall.id,
            argumentsDelta: toolCall.arguments,
        };
    }
}

export async function* transformStream(
    stream: AsyncIterable<ChatCompletionChunk>,
    adapterOptions: OpenAIChatCompletionsAdapterOptions = {}
): AsyncIterable<StreamEvent> {
    const bufferedToolCalls = new Map<number, BufferedToolCall>();
    const emittedToolCalls = new Set<string>();

    let finishReason: FinishReason = 'unknown';
    let textOpen = false;
    let reasoningOpen = false;
    let usage: GenerateResult['usage'] = {
        inputTokens: 0,
        outputTokens: 0,
        inputTokenDetails: {
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
        },
        outputTokenDetails: {},
    };
    const startText = function* (): Iterable<StreamEvent> {
        if (textOpen) {
            return;
        }

        textOpen = true;
        yield { type: 'text-start' };
    };
    const closeText = function* (): Iterable<StreamEvent> {
        if (!textOpen) {
            return;
        }

        textOpen = false;
        yield { type: 'text-end' };
    };
    const startReasoning = function* (): Iterable<StreamEvent> {
        if (reasoningOpen) {
            return;
        }

        reasoningOpen = true;
        yield { type: 'reasoning-start' };
    };
    const closeReasoning = function* (): Iterable<StreamEvent> {
        if (!reasoningOpen) {
            return;
        }

        reasoningOpen = false;
        yield {
            type: 'reasoning-end',
            ...(adapterOptions.reasoning
                ? {
                      providerMetadata: {
                          [adapterOptions.reasoning.providerMetadataKey]: {},
                      },
                  }
                : {}),
        };
    };

    for await (const chunk of stream) {
        if (chunk.usage) {
            const reasoningTokens =
                chunk.usage.completion_tokens_details?.reasoning_tokens;
            usage = {
                inputTokens: chunk.usage.prompt_tokens ?? 0,
                outputTokens: normalizeOutputTokens(
                    chunk.usage.completion_tokens ?? 0,
                    reasoningTokens,
                    adapterOptions.reasoningTokenAccounting
                ),
                inputTokenDetails: {
                    cacheReadTokens:
                        chunk.usage.prompt_tokens_details?.cached_tokens ?? 0,
                    cacheWriteTokens:
                        chunk.usage.prompt_tokens_details?.cache_write_tokens ??
                        0,
                },
                outputTokenDetails: {
                    ...(reasoningTokens !== undefined
                        ? { reasoningTokens }
                        : {}),
                },
            };
        }

        const choice = chunk.choices[0];
        if (!choice) {
            continue;
        }

        const reasoningDelta = adapterOptions.compatibility
            ? extractCompatibleReasoningText(choice.delta)
            : undefined;
        if (reasoningDelta !== undefined) {
            yield* closeText();
            yield* startReasoning();
            yield {
                type: 'reasoning-delta',
                text: reasoningDelta,
            };
        }

        if (choice.delta.content) {
            yield* closeReasoning();
            yield* startText();
            yield {
                type: 'text-delta',
                text: choice.delta.content,
            };
        }

        if (choice.delta.tool_calls) {
            yield* closeReasoning();
            yield* closeText();
            for (const partialToolCall of choice.delta.tool_calls) {
                const current = bufferedToolCalls.get(
                    partialToolCall.index
                ) ?? {
                    id: partialToolCall.id ?? `tool-${partialToolCall.index}`,
                    name: '',
                    arguments: '',
                    started: false,
                };

                // The id and name are fixed once the call has started, so
                // every event of the call carries the same ones.
                if (partialToolCall.id && !current.started) {
                    current.id = partialToolCall.id;
                }
                if (partialToolCall.function?.name && !current.started) {
                    current.name = partialToolCall.function.name;
                }
                const argumentsDelta =
                    partialToolCall.function?.arguments ?? '';
                current.arguments += argumentsDelta;
                bufferedToolCalls.set(partialToolCall.index, current);

                // Some servers send the name after the first chunk; the call
                // starts once it is known, with the arguments buffered so far.
                if (!current.started && current.name) {
                    yield* startToolCall(current);
                } else if (current.started && argumentsDelta) {
                    yield {
                        type: 'tool-call-delta',
                        toolCallId: current.id,
                        argumentsDelta,
                    };
                }
            }
        }

        if (choice.finish_reason) {
            finishReason = mapFinishReason(
                choice.finish_reason,
                bufferedToolCalls.size > 0
            );
        }

        if (finishReason === 'tool-calls') {
            yield* closeReasoning();
            yield* closeText();
            for (const toolCall of bufferedToolCalls.values()) {
                if (emittedToolCalls.has(toolCall.id)) {
                    continue;
                }

                if (!toolCall.started) {
                    yield* startToolCall(toolCall);
                }
                emittedToolCalls.add(toolCall.id);
                yield {
                    type: 'tool-call-end',
                    toolCall: {
                        id: toolCall.id,
                        name: toolCall.name,
                        arguments: safeParseJsonObject(toolCall.arguments),
                    },
                };
            }
        }
    }

    yield* closeReasoning();
    yield* closeText();

    yield {
        type: 'finish',
        finishReason,
        usage,
    };
}

function mapReasoningToRequestFields(
    modelId: string,
    options: GenerateOptions,
    capabilities: OpenAICompatibleModelCapabilities
) {
    if (!options.reasoning) {
        return {};
    }

    if (
        capabilities.reasoning.mode === 'unsupported' ||
        capabilities.reasoning.supportedEfforts.length === 0
    ) {
        return {};
    }

    const clampedEffort = clampReasoningEffort(
        options.reasoning.effort,
        capabilities.reasoning.supportedEfforts
    );

    return {
        reasoning_effort: toOpenAIReasoningEffort(
            clampedEffort,
            modelId,
            capabilities
        ),
    };
}

function createAssistantParts(
    reasoning: string | null,
    content: string | null,
    toolCalls: ToolCall[],
    reasoningProviderMetadataKey?: string
): AssistantContentPart[] {
    const parts: AssistantContentPart[] = [];

    if (reasoning) {
        parts.push({
            type: 'reasoning',
            text: reasoning,
            ...(reasoningProviderMetadataKey
                ? {
                      providerMetadata: {
                          [reasoningProviderMetadataKey]: {},
                      },
                  }
                : {}),
        });
    }
    if (content) {
        parts.push({
            type: 'text',
            text: content,
        });
    }
    for (const toolCall of toolCalls) {
        parts.push({
            type: 'tool-call',
            toolCall,
        });
    }

    return parts;
}

function extractTextContent(content: unknown): string | null {
    if (typeof content === 'string') {
        return content;
    }
    if (!Array.isArray(content)) {
        return null;
    }

    const text = content
        .flatMap((item) => {
            if (!item || typeof item !== 'object') {
                return [];
            }
            const textValue = (item as { text?: unknown }).text;
            return typeof textValue === 'string' ? [textValue] : [];
        })
        .join('');

    return text.length > 0 ? text : null;
}
