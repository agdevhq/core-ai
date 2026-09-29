import { APIError } from 'openai';
import type {
    Response,
    ResponseCreateParamsNonStreaming,
    ResponseCreateParamsStreaming,
    ResponseFunctionToolCall,
    ResponseInputItem,
    ResponseOutputItem,
    ResponseOutputMessage,
    ResponseReasoningItem,
    ResponseStreamEvent,
    ResponseToolSearchCall,
    ResponseUsage,
} from 'openai/resources/responses/responses';
import type {
    AssistantContentPart,
    FinishReason,
    GenerateOptions,
    GenerateResult,
    Message,
    ResolvedToolDiscovery,
    StreamEvent,
    ToolCall,
    ToolDiscoveryCallPart,
    ToolDiscoveryResultMessage,
    ToolResultMessage,
    ToolSnapshot,
    UserContentPart,
    ValidateMessagesOptions,
} from '@core-ai/core-ai';
import {
    createToolDiscoveryCallPart,
    getDiscoveryCalls,
    getEmulatedToolSet,
    getProviderMetadata,
    getToolDiscoveryArguments,
    getToolDiscoveryNote,
    clampReasoningEffort,
    resolveToolDiscovery,
    toToolDiscoveryToolCall,
    toToolDiscoveryToolResult,
    UnsupportedInputModalityError,
    ValidationError,
    validateMessages,
    validateToolSchemaStrictness,
} from '@core-ai/core-ai';
import {
    getOpenAIModelCapabilities,
    toOpenAIResponsesCapabilities,
    toOpenAIReasoningEffort,
    type OpenAICompatibleModelCapabilities,
} from './model-capabilities.ts';
import {
    convertResponseTool,
    convertResponseTools,
    convertToolChoice,
} from './shared/tools.ts';
import type { OpenAIRequestOptions } from './shared/structured-output.ts';
import {
    safeParseJsonObject,
    validateOpenAIReasoningConfig,
    validateReasoningConfig,
} from './shared/utils.ts';
import {
    parseOpenAIResponsesGenerateProviderOptions,
    type OpenAIResponsesGenerateProviderOptions,
    type OpenAIResponsesGenerateProviderOptionsConfig,
} from './provider-options.ts';

export { validateOpenAIReasoningConfig };

export const DEFAULT_PROVIDER_ID = 'openai';

/**
 * Wrappers around the Responses API (e.g. `@core-ai/azure-openai`) resolve
 * capabilities from their own registry and report their own provider id in
 * errors / reasoning `providerMetadata`. Both default to first-party OpenAI
 * when omitted — Azure must keep a distinct namespace so encrypted reasoning
 * from one endpoint is never forwarded to the other.
 */
export type OpenAIResponsesAdapterOptions = {
    capabilities?: OpenAICompatibleModelCapabilities;
    providerId?: string;
    providerOptions?: OpenAIResponsesGenerateProviderOptionsConfig;
};

type ResolvedAdapterOptions = {
    capabilities: OpenAICompatibleModelCapabilities;
    providerId: string;
};

function resolveAdapterOptions(
    modelId: string,
    adapterOptions: OpenAIResponsesAdapterOptions
): ResolvedAdapterOptions {
    return {
        // Callers that pass capabilities (the provider factory) have already
        // applied the Responses-specific restrictions; only the fallback
        // lookup applies them here.
        capabilities:
            adapterOptions.capabilities ??
            toOpenAIResponsesCapabilities(getOpenAIModelCapabilities(modelId)),
        // Also the ownership key for encrypted reasoning metadata — Azure
        // (`azure-openai`) must not share the `openai` namespace.
        providerId: adapterOptions.providerId ?? DEFAULT_PROVIDER_ID,
    };
}

export type OpenAIReasoningMetadata = {
    encryptedContent?: string;
};

type ConvertMessagesOptions = {
    includeReasoning?: boolean;
    /**
     * Ownership namespace for encrypted reasoning metadata. Defaults to
     * `'openai'`; Azure OpenAI passes `'azure-openai'`.
     */
    providerId?: string;
    /**
     * Renders tool discovery natively with client-executed `tool_search`.
     * Without it, discovery calls and results are emulated as function calls
     * and function call outputs.
     */
    nativeToolDiscovery?: NativeToolDiscovery;
    /** Maps audio parts to Responses `input_audio` data URLs. */
    acceptAudio?: boolean;
};

type NativeToolDiscovery = {
    /**
     * The latest snapshot of each discovered tool the request does not
     * declare, by name, with `strict` as the model can take it. Names of the
     * caller's tools are absent: their definitions win, so they are never
     * loaded by `tool_search_output`.
     */
    discoveredTools: ReadonlyMap<string, ToolSnapshot>;
};

/** Conversion state: the names loaded by the outputs converted so far. */
type NativeToolDiscoveryState = NativeToolDiscovery & {
    loadedToolNames: Set<string>;
};

type ResponsesReasoningAdapterOptions = {
    providerId?: string;
};

const ENCRYPTED_REASONING_INCLUDE = 'reasoning.encrypted_content';
const REASONING_SUMMARY_SEPARATOR = '\n\n';
const RESPONSES_AUDIO_REJECTION =
    'OpenAI Responses does not accept audio input; use provider.chat.chatModel() with an audio-capable Chat Completions model';

const RESPONSES_AUDIO_MEDIA_TYPES: Readonly<Record<string, string>> = {
    'audio/wav': 'audio/wav',
    'audio/mp3': 'audio/mpeg',
    'audio/mpeg': 'audio/mpeg',
    'audio/mp4': 'audio/mp4',
    'audio/webm': 'audio/webm',
    'audio/ogg': 'audio/ogg',
};

export function convertMessages(
    messages: Message[],
    options: ConvertMessagesOptions = {}
): ResponseInputItem[] {
    const includeReasoning = options.includeReasoning ?? true;
    const providerId = options.providerId ?? DEFAULT_PROVIDER_ID;
    const nativeToolDiscovery = options.nativeToolDiscovery && {
        ...options.nativeToolDiscovery,
        loadedToolNames: new Set<string>(),
    };
    const items: ResponseInputItem[] = [];
    // Notes of native discovery results, sent once the step's tool outputs
    // are complete: before the next user or assistant message, or before a
    // system message once every call of the step is answered.
    let pendingNotes: string[] = [];
    let unansweredCallIds = new Set<string>();

    for (const message of messages) {
        if (
            message.role === 'user' ||
            message.role === 'assistant' ||
            (message.role === 'system' && unansweredCallIds.size === 0)
        ) {
            items.push(...convertNotes(pendingNotes));
            pendingNotes = [];
        }
        if (message.role === 'assistant') {
            unansweredCallIds = new Set(
                message.parts.flatMap((part) =>
                    part.type === 'tool-call'
                        ? [part.toolCall.id]
                        : part.type === 'tool-discovery-call'
                          ? [part.discoveryCall.id]
                          : []
                )
            );
        } else if (message.role === 'tool') {
            unansweredCallIds.delete(message.toolCallId);
        } else if (message.role === 'tool-discovery') {
            unansweredCallIds.delete(message.discoveryCallId);
        }

        if (message.role === 'tool-discovery' && nativeToolDiscovery) {
            items.push(
                convertToolDiscoveryResult(message, nativeToolDiscovery)
            );
            const note = getToolDiscoveryNote(message);
            if (note !== undefined) {
                pendingNotes.push(note);
            }
            continue;
        }

        items.push(
            ...convertMessage(
                message,
                includeReasoning,
                providerId,
                nativeToolDiscovery,
                options.acceptAudio ?? false
            )
        );
    }
    items.push(...convertNotes(pendingNotes));

    return items;
}

function convertMessage(
    message: Message,
    includeReasoning: boolean,
    providerId: string,
    nativeToolDiscovery: NativeToolDiscoveryState | undefined,
    acceptAudio: boolean
): ResponseInputItem[] {
    if (message.role === 'system') {
        return [
            {
                role: 'developer',
                content: message.content,
            } as ResponseInputItem,
        ];
    }

    if (message.role === 'user') {
        return [
            {
                role: 'user',
                content:
                    typeof message.content === 'string'
                        ? message.content
                        : message.content.map((part) =>
                              convertUserContentPart(part, acceptAudio)
                          ),
            } as ResponseInputItem,
        ];
    }

    if (message.role === 'assistant') {
        return convertAssistantMessage(
            message.parts,
            includeReasoning,
            providerId,
            nativeToolDiscovery
        );
    }

    if (message.role === 'tool-discovery') {
        return [convertToolResult(toToolDiscoveryToolResult(message))];
    }

    return [convertToolResult(message)];
}

function convertToolResult(message: ToolResultMessage): ResponseInputItem {
    return {
        type: 'function_call_output',
        call_id: message.toolCallId,
        output: message.content,
    } as ResponseInputItem;
}

/**
 * The discovered tools become deferred functions of a client
 * `tool_search_output`, each output with the snapshots it holds. A refreshed
 * definition leaves earlier outputs as they are, so it keeps the prompt
 * cache, and the model uses the newest definition of a name (live-verified).
 * Caller-named snapshots are omitted, and a snapshot keeps `strict` only
 * while its name's latest snapshot does: a refresh that changes whether a
 * name is strict, or a caller tool taking over its name, re-renders every
 * earlier output of that name and rewrites the cache from the first one.
 */
function convertToolDiscoveryResult(
    message: ToolDiscoveryResultMessage,
    { discoveredTools, loadedToolNames }: NativeToolDiscoveryState
): ResponseInputItem {
    const tools = message.tools.flatMap((tool) => {
        const latest = discoveredTools.get(tool.name);
        if (latest === undefined) {
            return [];
        }
        loadedToolNames.add(tool.name);
        const { strict: _strict, ...nonStrictTool } = tool;
        return [
            {
                ...convertResponseTool(
                    latest.strict === true ? tool : nonStrictTool
                ),
                defer_loading: true,
            },
        ];
    });
    return {
        type: 'tool_search_output',
        call_id: message.discoveryCallId,
        execution: 'client',
        status: 'completed',
        tools,
    };
}

/**
 * `tool_search_output` has no text field, so the notes of empty results
 * follow the step's tool outputs as one developer message. A user message
 * there would end the turn and drop the step's reasoning.
 */
function convertNotes(notes: readonly string[]): ResponseInputItem[] {
    return notes.length > 0
        ? [
              {
                  role: 'developer',
                  content: notes.map((text) => ({
                      type: 'input_text' as const,
                      text,
                  })),
              },
          ]
        : [];
}

function convertToolDiscoveryCall(
    part: ToolDiscoveryCallPart
): ResponseInputItem {
    return {
        type: 'tool_search_call',
        call_id: part.discoveryCall.id,
        execution: 'client',
        status: 'completed',
        arguments: getToolDiscoveryArguments(part.discoveryCall),
    };
}

/**
 * The API requires replayed calls to a tool loaded by `tool_search_output`
 * to carry a `namespace`, which equals the tool name.
 */
function convertFunctionCall(
    toolCall: ToolCall,
    nativeToolDiscovery: NativeToolDiscoveryState | undefined
): ResponseInputItem {
    return {
        type: 'function_call',
        call_id: toolCall.id,
        name: toolCall.name,
        arguments: JSON.stringify(toolCall.arguments),
        ...(nativeToolDiscovery?.loadedToolNames.has(toolCall.name)
            ? { namespace: toolCall.name }
            : {}),
    } as ResponseInputItem;
}

function convertAssistantMessage(
    parts: AssistantContentPart[],
    includeReasoning: boolean,
    providerId: string,
    nativeToolDiscovery: NativeToolDiscoveryState | undefined
): ResponseInputItem[] {
    const items: ResponseInputItem[] = [];
    const textParts: string[] = [];

    const flushTextBuffer = () => {
        if (textParts.length === 0) {
            return;
        }

        items.push({
            role: 'assistant',
            content: textParts.join('\n\n'),
        } as ResponseInputItem);
        textParts.length = 0;
    };

    for (const part of parts) {
        if (part.type === 'text') {
            textParts.push(part.text);
            continue;
        }

        if (part.type === 'reasoning') {
            if (
                !includeReasoning ||
                getProviderMetadata<OpenAIReasoningMetadata>(
                    part.providerMetadata,
                    providerId
                ) == null
            ) {
                if (part.text.length > 0) {
                    textParts.push(`<thinking>${part.text}</thinking>`);
                }
                continue;
            }

            flushTextBuffer();
            const encryptedContent = getEncryptedReasoningContent(
                part,
                providerId
            );
            items.push({
                type: 'reasoning',
                summary: [
                    {
                        type: 'summary_text',
                        text: part.text,
                    },
                ],
                ...(encryptedContent
                    ? { encrypted_content: encryptedContent }
                    : {}),
            } as ResponseInputItem);
            continue;
        }

        flushTextBuffer();
        if (part.type === 'tool-call') {
            items.push(convertFunctionCall(part.toolCall, nativeToolDiscovery));
        } else if (nativeToolDiscovery) {
            items.push(convertToolDiscoveryCall(part));
        } else {
            items.push(
                convertFunctionCall(
                    toToolDiscoveryToolCall(part).toolCall,
                    undefined
                )
            );
        }
    }

    flushTextBuffer();

    return items;
}

function getEncryptedReasoningContent(
    part: Extract<AssistantContentPart, { type: 'reasoning' }>,
    providerId: string
): string | undefined {
    const { encryptedContent } =
        getProviderMetadata<OpenAIReasoningMetadata>(
            part.providerMetadata,
            providerId
        ) ?? {};
    return typeof encryptedContent === 'string' && encryptedContent.length > 0
        ? encryptedContent
        : undefined;
}

function createReasoningProviderMetadata(
    providerId: string,
    encryptedContent?: string
): Record<string, OpenAIReasoningMetadata> {
    return {
        [providerId]: {
            ...(encryptedContent ? { encryptedContent } : {}),
        },
    };
}

function toResponsesAudioDataUrl(source: {
    mediaType: string;
    data: string;
}): string {
    if (source.mediaType.toLowerCase() === 'audio/pcm') {
        throw new ValidationError(
            'OpenAI Responses raw PCM audio requires a sample rate, which audio parts do not include. Send audio/wav, audio/mpeg, audio/mp4, audio/webm, or audio/ogg'
        );
    }

    const mediaType =
        RESPONSES_AUDIO_MEDIA_TYPES[source.mediaType.toLowerCase()];
    if (mediaType === undefined) {
        throw new ValidationError(
            `unsupported audio media type "${source.mediaType}"; OpenAI Responses accepts audio/wav, audio/mp3, audio/mpeg, audio/mp4, audio/webm, and audio/ogg`
        );
    }

    return `data:${mediaType};base64,${source.data}`;
}

function convertUserContentPart(part: UserContentPart, acceptAudio: boolean) {
    if (part.type === 'text') {
        return {
            type: 'input_text' as const,
            text: part.text,
        };
    }

    if (part.type === 'image') {
        const imageUrl =
            part.source.type === 'url'
                ? part.source.url
                : `data:${part.source.mediaType};base64,${part.source.data}`;

        return {
            type: 'input_image' as const,
            image_url: imageUrl,
        };
    }

    if (part.type === 'audio') {
        if (!acceptAudio) {
            throw new ValidationError(RESPONSES_AUDIO_REJECTION);
        }

        return {
            type: 'input_audio' as const,
            audio_url: toResponsesAudioDataUrl(part.source),
        };
    }

    return {
        type: 'input_file' as const,
        file_data: part.data,
        ...(part.filename ? { filename: part.filename } : {}),
    };
}

export function createGenerateRequest(
    modelId: string,
    options: GenerateOptions,
    adapterOptions: OpenAIResponsesAdapterOptions = {}
): ResponseCreateParamsNonStreaming {
    return createRequest(
        modelId,
        options,
        false,
        adapterOptions
    ) as unknown as ResponseCreateParamsNonStreaming;
}

export function createStreamRequest(
    modelId: string,
    options: GenerateOptions,
    adapterOptions: OpenAIResponsesAdapterOptions = {}
): ResponseCreateParamsStreaming {
    return createRequest(
        modelId,
        options,
        true,
        adapterOptions
    ) as unknown as ResponseCreateParamsStreaming;
}

function createRequest(
    modelId: string,
    options: OpenAIRequestOptions,
    stream: boolean,
    adapterOptions: OpenAIResponsesAdapterOptions
) {
    const resolved = resolveAdapterOptions(modelId, adapterOptions);
    const openaiOptions = parseOpenAIResponsesGenerateProviderOptions(
        options.providerOptions,
        adapterOptions.providerOptions
    );
    const toolDiscovery = resolveToolDiscovery(options, {
        capabilities: resolved.capabilities,
        providerId: resolved.providerId,
        modelId,
        emulate: openaiOptions?.emulateToolDiscovery,
    });
    const request: Record<string, unknown> = {
        ...createRequestBase(modelId, options, resolved, toolDiscovery),
        ...(stream ? { stream: true as const } : {}),
        ...(options.structuredOutputFormat
            ? { text: { format: options.structuredOutputFormat } }
            : {}),
        ...mapOpenAIProviderOptionsToRequestFields(openaiOptions),
    };

    // Always-on models reason without being asked, so their reasoning items
    // need encrypted content for stateless (`store: false`) round trips too.
    const reasoningMode = resolved.capabilities.reasoning.mode;
    if (
        reasoningMode === 'always-on' ||
        (options.reasoning && reasoningMode !== 'unsupported')
    ) {
        request.include = mergeInclude(request.include, [
            ENCRYPTED_REASONING_INCLUDE,
        ]);
    }

    return request;
}

function createRequestBase(
    modelId: string,
    options: GenerateOptions,
    { capabilities, providerId }: ResolvedAdapterOptions,
    toolDiscovery: ResolvedToolDiscovery
) {
    validateReasoningConfig(modelId, options, capabilities, providerId);
    validateResponsesMessages({
        messages: options.messages,
        capabilities,
        modelId,
        providerId,
    });
    const tools = convertRequestTools(options, toolDiscovery, {
        capabilities,
        modelId,
        providerId,
    });

    return {
        model: modelId,
        store: false as const,
        input: convertMessages(options.messages, {
            includeReasoning: capabilities.reasoning.mode !== 'unsupported',
            acceptAudio: capabilities.modalities.input.includes('audio'),
            providerId,
            ...(toolDiscovery.rendering === 'native'
                ? {
                      nativeToolDiscovery: {
                          discoveredTools: new Map(
                              toolDiscovery.discoveredTools.map((tool) => [
                                  tool.name,
                                  tool,
                              ])
                          ),
                      },
                  }
                : {}),
        }),
        ...(tools.length > 0 ? { tools } : {}),
        ...(options.toolChoice
            ? { tool_choice: convertResponseToolChoice(options.toolChoice) }
            : {}),
        ...mapReasoningToRequestFields(modelId, options, capabilities),
        ...mapSamplingToRequestFields(options),
    };
}

/**
 * Natively, the request declares the caller's functions and a client
 * `tool_search` tool; discovered tools exist only inside the
 * `tool_search_output` items of the input. Emulated, every tool is an
 * ordinary function.
 */
function convertRequestTools(
    options: GenerateOptions,
    toolDiscovery: ResolvedToolDiscovery,
    validationOptions: Parameters<typeof convertResponseTools>[1]
) {
    const toolSet = getEmulatedToolSet(options.tools, toolDiscovery) ?? {};
    if (toolDiscovery.rendering === 'emulated') {
        return convertResponseTools(toolSet, validationOptions);
    }

    validateToolSchemaStrictness({ tools: toolSet, ...validationOptions });
    return [
        ...Object.values(options.tools ?? {}).map(convertResponseTool),
        {
            type: 'tool_search' as const,
            execution: 'client' as const,
            description: toolDiscovery.discoveryTool.description,
            parameters: toolDiscovery.discoveryTool.parameters,
        },
    ];
}

function validateResponsesMessages(options: ValidateMessagesOptions): void {
    try {
        validateMessages(options);
    } catch (error) {
        if (
            error instanceof UnsupportedInputModalityError &&
            error.unsupportedModalities.includes('audio')
        ) {
            error.message = `${error.message}. ${RESPONSES_AUDIO_REJECTION}`;
        }
        throw error;
    }
}

function convertResponseToolChoice(
    choice: NonNullable<GenerateOptions['toolChoice']>
) {
    const converted = convertToolChoice(choice);

    if (typeof converted === 'string') {
        return converted;
    }

    return {
        type: 'function' as const,
        name: converted.function.name,
    };
}

function mergeInclude(
    value: unknown,
    requiredIncludes: string[]
): string[] | undefined {
    const include = Array.isArray(value)
        ? value.filter((item): item is string => typeof item === 'string')
        : [];

    for (const requiredInclude of requiredIncludes) {
        if (!include.includes(requiredInclude)) {
            include.push(requiredInclude);
        }
    }

    return include.length > 0 ? include : undefined;
}

function mapSamplingToRequestFields(
    options: Pick<GenerateOptions, 'temperature' | 'maxTokens' | 'topP'>
) {
    return {
        ...(options.temperature !== undefined
            ? { temperature: options.temperature }
            : {}),
        ...(options.maxTokens !== undefined
            ? { max_output_tokens: options.maxTokens }
            : {}),
        ...(options.topP !== undefined ? { top_p: options.topP } : {}),
    };
}

function mapOpenAIProviderOptionsToRequestFields(
    options: OpenAIResponsesGenerateProviderOptions | undefined
) {
    return {
        ...(options?.store !== undefined ? { store: options.store } : {}),
        ...(options?.serviceTier !== undefined
            ? { service_tier: options.serviceTier }
            : {}),
        ...(options?.include ? { include: options.include } : {}),
        ...(options?.parallelToolCalls !== undefined
            ? { parallel_tool_calls: options.parallelToolCalls }
            : {}),
        ...(options?.user !== undefined ? { user: options.user } : {}),
        ...(options?.promptCacheKey !== undefined
            ? { prompt_cache_key: options.promptCacheKey }
            : {}),
    };
}

export function mapGenerateResponse(
    response: Response,
    adapterOptions: ResponsesReasoningAdapterOptions = {}
): GenerateResult {
    if (response.status === 'failed') {
        throw createInBandStreamError(
            response.error ?? {
                message: 'Response failed without error details',
            }
        );
    }

    const providerId = adapterOptions.providerId ?? DEFAULT_PROVIDER_ID;
    const parts: AssistantContentPart[] = [];

    for (const item of response.output) {
        if (isReasoningItem(item)) {
            const reasoningPart = mapReasoningPart(item, providerId);
            if (reasoningPart) {
                parts.push(reasoningPart);
            }
            continue;
        }

        if (isOutputMessage(item)) {
            parts.push(...mapMessageTextParts(item));
            continue;
        }

        if (isFunctionToolCall(item)) {
            parts.push({
                type: 'tool-call',
                toolCall: {
                    id: item.call_id,
                    name: item.name,
                    arguments: safeParseJsonObject(item.arguments),
                },
            });
            continue;
        }

        if (isToolSearchCall(item)) {
            parts.push(mapToolSearchCall(item));
        }
    }

    const content = getTextContent(parts);
    const reasoning = getReasoningText(parts);
    const toolCalls = getToolCalls(parts);
    const discoveryCalls = getDiscoveryCalls(parts);

    return {
        parts,
        content,
        reasoning,
        toolCalls,
        discoveryCalls,
        finishReason: mapFinishReason(
            response,
            toolCalls.length > 0 || discoveryCalls.length > 0
        ),
        usage: mapUsage(response.usage),
    };
}

/** A client `tool_search_call` is the model's discovery call. */
function mapToolSearchCall(
    item: ResponseToolSearchCall
): ToolDiscoveryCallPart {
    return createToolDiscoveryCallPart(item.call_id ?? item.id, item.arguments);
}

function mapReasoningPart(
    item: ResponseReasoningItem,
    providerId: string
): Extract<AssistantContentPart, { type: 'reasoning' }> | null {
    const text = getReasoningSummaryText(item.summary);
    const encryptedContent =
        typeof item.encrypted_content === 'string' &&
        item.encrypted_content.length > 0
            ? item.encrypted_content
            : undefined;

    if (text.length === 0 && !encryptedContent) {
        return null;
    }

    return {
        type: 'reasoning',
        text,
        providerMetadata: createReasoningProviderMetadata(
            providerId,
            encryptedContent
        ),
    };
}

function getReasoningSummaryText(
    summary: ResponseReasoningItem['summary']
): string {
    return summary.map((item) => item.text).join(REASONING_SUMMARY_SEPARATOR);
}

function mapMessageTextParts(
    message: ResponseOutputMessage
): AssistantContentPart[] {
    return message.content.flatMap((contentItem) =>
        contentItem.type === 'output_text' && contentItem.text.length > 0
            ? [{ type: 'text' as const, text: contentItem.text }]
            : []
    );
}

function getTextContent(parts: AssistantContentPart[]): string | null {
    return getJoinedPartText(parts, 'text', '');
}

function getReasoningText(parts: AssistantContentPart[]): string | null {
    return getJoinedPartText(parts, 'reasoning', REASONING_SUMMARY_SEPARATOR);
}

function getJoinedPartText(
    parts: AssistantContentPart[],
    type: 'text' | 'reasoning',
    separator: string
): string | null {
    const text = parts
        .flatMap((part) =>
            part.type === type && 'text' in part ? [part.text] : []
        )
        .join(separator);
    return text.length > 0 ? text : null;
}

function getToolCalls(parts: AssistantContentPart[]): ToolCall[] {
    return parts.flatMap((part) =>
        part.type === 'tool-call' ? [part.toolCall] : []
    );
}

function mapFinishReason(
    response: Response,
    hasPendingCalls: boolean
): FinishReason {
    const incompleteReason = response.incomplete_details?.reason;
    if (incompleteReason === 'max_output_tokens') {
        return 'length';
    }
    if (incompleteReason === 'content_filter') {
        return 'content-filter';
    }

    if (hasPendingCalls) {
        return 'tool-calls';
    }

    if (response.status === 'completed') {
        return 'stop';
    }

    return 'unknown';
}

function mapUsage(usage: ResponseUsage | undefined): GenerateResult['usage'] {
    const reasoningTokens = usage?.output_tokens_details?.reasoning_tokens;

    return {
        inputTokens: usage?.input_tokens ?? 0,
        outputTokens: usage?.output_tokens ?? 0,
        inputTokenDetails: {
            cacheReadTokens: usage?.input_tokens_details?.cached_tokens ?? 0,
            cacheWriteTokens:
                usage?.input_tokens_details?.cache_write_tokens ?? 0,
        },
        outputTokenDetails: {
            ...(reasoningTokens !== undefined ? { reasoningTokens } : {}),
        },
    };
}

type BufferedToolCall = {
    id: string;
    name: string;
    arguments: string;
};

type ReasoningStartEvent = Extract<StreamEvent, { type: 'reasoning-start' }>;
type ReasoningEndEvent = Extract<StreamEvent, { type: 'reasoning-end' }>;

type ReasoningSummaryPart = {
    itemId: string;
    summaryIndex: number;
};

function getReasoningSummaryKey(part: ReasoningSummaryPart): string {
    return `${part.itemId}:${part.summaryIndex}`;
}

function isSameReasoningSummaryPart(
    left: ReasoningSummaryPart,
    right: ReasoningSummaryPart
): boolean {
    return (
        left.itemId === right.itemId && left.summaryIndex === right.summaryIndex
    );
}

function getReasoningStartTransition(reasoningStarted: boolean): {
    nextReasoningStarted: boolean;
    event: ReasoningStartEvent | null;
} {
    if (reasoningStarted) {
        return {
            nextReasoningStarted: true,
            event: null,
        };
    }

    return {
        nextReasoningStarted: true,
        event: { type: 'reasoning-start' },
    };
}

function getReasoningEndTransition(
    reasoningStarted: boolean,
    providerMetadata: ReasoningEndEvent['providerMetadata']
): {
    nextReasoningStarted: boolean;
    event: ReasoningEndEvent | null;
} {
    if (!reasoningStarted) {
        return {
            nextReasoningStarted: false,
            event: null,
        };
    }

    return {
        nextReasoningStarted: false,
        event: {
            type: 'reasoning-end',
            providerMetadata,
        },
    };
}

export async function* transformStream(
    stream: AsyncIterable<ResponseStreamEvent>,
    adapterOptions: ResponsesReasoningAdapterOptions = {}
): AsyncIterable<StreamEvent> {
    const providerId = adapterOptions.providerId ?? DEFAULT_PROVIDER_ID;
    const emptyReasoningMetadata = createReasoningProviderMetadata(providerId);
    const bufferedToolCalls = new Map<number, BufferedToolCall>();
    const emittedToolCalls = new Set<string>();
    const startedToolCalls = new Set<string>();
    const seenSummaryDeltas = new Set<string>();
    const emittedReasoningItems = new Set<string>();
    const emittedToolSearchCalls = new Set<string>();

    let latestResponse: Response | undefined;
    let textOpen = false;
    let reasoningStarted = false;
    let latestReasoningSummaryPart: ReasoningSummaryPart | undefined;

    const upsertBufferedToolCall = (
        outputIndex: number,
        getNextToolCall: (
            bufferedToolCall: BufferedToolCall | undefined
        ) => BufferedToolCall
    ): BufferedToolCall => {
        const nextToolCall = getNextToolCall(
            bufferedToolCalls.get(outputIndex)
        );
        bufferedToolCalls.set(outputIndex, nextToolCall);
        return nextToolCall;
    };

    const getNextReasoningStartEvent = (): ReasoningStartEvent | null => {
        const transition = getReasoningStartTransition(reasoningStarted);
        reasoningStarted = transition.nextReasoningStarted;
        return transition.event;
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

    const emitToolSearchCall = function* (
        item: ResponseToolSearchCall
    ): Iterable<StreamEvent> {
        if (emittedToolSearchCalls.has(item.id)) {
            return;
        }

        emittedToolSearchCalls.add(item.id);
        yield* closeText();
        yield mapToolSearchCall(item);
    };

    const getNextReasoningEndEvent = (
        providerMetadata: ReasoningEndEvent['providerMetadata']
    ): ReasoningEndEvent | null => {
        const transition = getReasoningEndTransition(
            reasoningStarted,
            providerMetadata
        );
        reasoningStarted = transition.nextReasoningStarted;
        if (transition.event) {
            latestReasoningSummaryPart = undefined;
        }
        return transition.event;
    };

    const getReasoningSummarySeparatorEvent = (
        currentPart: ReasoningSummaryPart
    ): Extract<StreamEvent, { type: 'reasoning-delta' }> | null => {
        const previousPart = latestReasoningSummaryPart;
        latestReasoningSummaryPart = currentPart;

        if (
            previousPart === undefined ||
            isSameReasoningSummaryPart(previousPart, currentPart)
        ) {
            return null;
        }

        return {
            type: 'reasoning-delta',
            text: REASONING_SUMMARY_SEPARATOR,
        };
    };

    for await (const event of stream) {
        if (event.type === 'error') {
            throw createInBandStreamError(event);
        }

        if (event.type === 'response.failed') {
            throw createInBandStreamError(
                event.response.error ?? {
                    message: 'Response failed without error details',
                }
            );
        }

        if (event.type === 'response.reasoning_summary_text.delta') {
            const summaryPart = {
                itemId: event.item_id,
                summaryIndex: event.summary_index,
            };
            seenSummaryDeltas.add(getReasoningSummaryKey(summaryPart));
            emittedReasoningItems.add(event.item_id);

            const reasoningStartEvent = getNextReasoningStartEvent();
            if (reasoningStartEvent) {
                yield* closeText();
                yield reasoningStartEvent;
            }

            const separatorEvent =
                getReasoningSummarySeparatorEvent(summaryPart);
            if (separatorEvent) {
                yield separatorEvent;
            }

            yield {
                type: 'reasoning-delta',
                text: event.delta,
            };
            continue;
        }

        if (event.type === 'response.reasoning_summary_text.done') {
            const summaryPart = {
                itemId: event.item_id,
                summaryIndex: event.summary_index,
            };
            const key = getReasoningSummaryKey(summaryPart);
            if (!seenSummaryDeltas.has(key) && event.text.length > 0) {
                emittedReasoningItems.add(event.item_id);

                const reasoningStartEvent = getNextReasoningStartEvent();
                if (reasoningStartEvent) {
                    yield* closeText();
                    yield reasoningStartEvent;
                }

                const separatorEvent =
                    getReasoningSummarySeparatorEvent(summaryPart);
                if (separatorEvent) {
                    yield separatorEvent;
                }

                yield {
                    type: 'reasoning-delta',
                    text: event.text,
                };
            }
            continue;
        }

        if (event.type === 'response.output_text.delta') {
            const reasoningEndEvent = getNextReasoningEndEvent(
                emptyReasoningMetadata
            );
            if (reasoningEndEvent) {
                yield reasoningEndEvent;
            }
            yield* startText();
            yield {
                type: 'text-delta',
                text: event.delta,
            };
            continue;
        }

        if (event.type === 'response.output_item.added') {
            if (!isFunctionToolCall(event.item)) {
                continue;
            }

            yield* closeText();
            const toolCallId = event.item.call_id;
            const toolCallName = event.item.name;
            const toolCallArguments = event.item.arguments;
            upsertBufferedToolCall(event.output_index, () => ({
                id: toolCallId,
                name: toolCallName,
                arguments: toolCallArguments,
            }));

            const shouldStartToolCall = !startedToolCalls.has(toolCallId);
            if (shouldStartToolCall) {
                startedToolCalls.add(toolCallId);
                yield {
                    type: 'tool-call-start',
                    toolCallId,
                    toolName: toolCallName,
                };
            }
            continue;
        }

        if (event.type === 'response.function_call_arguments.delta') {
            yield* closeText();
            const currentToolCall = upsertBufferedToolCall(
                event.output_index,
                (bufferedToolCall) => ({
                    id: bufferedToolCall?.id ?? event.item_id,
                    name: bufferedToolCall?.name ?? '',
                    arguments: `${bufferedToolCall?.arguments ?? ''}${event.delta}`,
                })
            );

            const shouldStartToolCall = !startedToolCalls.has(
                currentToolCall.id
            );
            if (shouldStartToolCall) {
                startedToolCalls.add(currentToolCall.id);
                yield {
                    type: 'tool-call-start',
                    toolCallId: currentToolCall.id,
                    toolName: currentToolCall.name,
                };
            }

            yield {
                type: 'tool-call-delta',
                toolCallId: currentToolCall.id,
                argumentsDelta: event.delta,
            };
            continue;
        }

        if (event.type === 'response.output_item.done') {
            if (isReasoningItem(event.item)) {
                if (!emittedReasoningItems.has(event.item.id)) {
                    const summaryText = getReasoningSummaryText(
                        event.item.summary
                    );
                    if (summaryText.length > 0) {
                        const reasoningStartEvent =
                            getNextReasoningStartEvent();
                        if (reasoningStartEvent) {
                            yield* closeText();
                            yield reasoningStartEvent;
                        }
                        yield {
                            type: 'reasoning-delta',
                            text: summaryText,
                        };
                    }
                }

                const encryptedContent =
                    typeof event.item.encrypted_content === 'string' &&
                    event.item.encrypted_content.length > 0
                        ? event.item.encrypted_content
                        : undefined;

                if (encryptedContent) {
                    const reasoningStartEvent = getNextReasoningStartEvent();
                    if (reasoningStartEvent) {
                        yield* closeText();
                        yield reasoningStartEvent;
                    }
                }

                const reasoningEndEvent = getNextReasoningEndEvent(
                    createReasoningProviderMetadata(
                        providerId,
                        encryptedContent
                    )
                );
                if (reasoningEndEvent) {
                    yield reasoningEndEvent;
                }
                continue;
            }

            if (isToolSearchCall(event.item)) {
                yield* emitToolSearchCall(event.item);
                continue;
            }

            if (!isFunctionToolCall(event.item)) {
                continue;
            }

            yield* closeText();
            const toolCallId = event.item.call_id;
            const toolCallName = event.item.name;
            const toolCallArguments = event.item.arguments;
            const currentToolCall = upsertBufferedToolCall(
                event.output_index,
                (bufferedToolCall) => ({
                    id: toolCallId,
                    name: toolCallName,
                    arguments:
                        toolCallArguments || bufferedToolCall?.arguments || '',
                })
            );

            if (!emittedToolCalls.has(currentToolCall.id)) {
                emittedToolCalls.add(currentToolCall.id);
                yield {
                    type: 'tool-call-end',
                    toolCall: {
                        id: currentToolCall.id,
                        name: currentToolCall.name,
                        arguments: safeParseJsonObject(
                            currentToolCall.arguments
                        ),
                    },
                };
            }
            continue;
        }

        if (
            event.type === 'response.completed' ||
            event.type === 'response.incomplete'
        ) {
            latestResponse = event.response;

            yield* closeText();
            const reasoningEndEvent = getNextReasoningEndEvent(
                emptyReasoningMetadata
            );
            if (reasoningEndEvent) {
                yield reasoningEndEvent;
            }

            for (const bufferedToolCall of bufferedToolCalls.values()) {
                if (emittedToolCalls.has(bufferedToolCall.id)) {
                    continue;
                }

                emittedToolCalls.add(bufferedToolCall.id);
                yield {
                    type: 'tool-call-end',
                    toolCall: {
                        id: bufferedToolCall.id,
                        name: bufferedToolCall.name,
                        arguments: safeParseJsonObject(
                            bufferedToolCall.arguments
                        ),
                    },
                };
            }

            for (const item of latestResponse.output) {
                if (isToolSearchCall(item)) {
                    yield* emitToolSearchCall(item);
                }
            }

            yield {
                type: 'finish',
                finishReason: mapFinishReason(
                    latestResponse,
                    bufferedToolCalls.size > 0 ||
                        emittedToolSearchCalls.size > 0
                ),
                usage: mapUsage(latestResponse.usage),
            };
            return;
        }
    }

    const reasoningEndEvent = getNextReasoningEndEvent(emptyReasoningMetadata);
    yield* closeText();
    if (reasoningEndEvent) {
        yield reasoningEndEvent;
    }

    const hasPendingCalls =
        bufferedToolCalls.size > 0 || emittedToolSearchCalls.size > 0;
    const usage = latestResponse
        ? mapUsage(latestResponse.usage)
        : mapUsage(undefined);
    const finishReason = latestResponse
        ? mapFinishReason(latestResponse, hasPendingCalls)
        : 'unknown';

    yield {
        type: 'finish',
        finishReason,
        usage,
    };
}

type InBandStreamErrorBody = {
    code?: string | null;
    message: string;
    param?: string | null;
};

/**
 * The Responses API delivers failures after the request was accepted
 * (HTTP 200) as `error` / `response.failed` events or a unary
 * `status: 'failed'` body. `openai-node` only throws for payloads with a
 * nested `error` field, so these shapes reach the adapter as ordinary
 * results. Raise them the same way the SDK does for nested in-band errors
 * so `wrapOpenAIError` classifies them from `code` / `message`.
 */
function createInBandStreamError(body: InBandStreamErrorBody): APIError {
    return new APIError(undefined, body, body.message, undefined);
}

function mapReasoningToRequestFields(
    modelId: string,
    options: GenerateOptions,
    capabilities: OpenAICompatibleModelCapabilities
) {
    if (!options.reasoning) {
        return {};
    }

    // An empty effort list means the model rejects the effort parameter.
    if (
        capabilities.reasoning.mode === 'unsupported' ||
        capabilities.reasoning.supportedEfforts.length === 0
    ) {
        return {};
    }

    const effort = toOpenAIReasoningEffort(
        clampReasoningEffort(
            options.reasoning.effort,
            capabilities.reasoning.supportedEfforts
        ),
        modelId,
        capabilities
    );

    return {
        reasoning: {
            effort,
            summary: 'auto' as const,
        },
    };
}

function isFunctionToolCall(
    item: ResponseOutputItem
): item is ResponseFunctionToolCall {
    return item.type === 'function_call';
}

function isToolSearchCall(
    item: ResponseOutputItem
): item is ResponseToolSearchCall {
    return item.type === 'tool_search_call' && item.execution === 'client';
}

function isOutputMessage(
    item: ResponseOutputItem
): item is ResponseOutputMessage {
    return item.type === 'message';
}

function isReasoningItem(
    item: ResponseOutputItem
): item is ResponseReasoningItem {
    return item.type === 'reasoning';
}
