import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
    type ChatCompletionResponse,
    type CompletionEvent,
} from '@mistralai/mistralai/models/components';
import {
    defineTool,
    ToolSchemaStrictnessError,
    ValidationError,
    type GenerateOptions,
    type Message,
    type ToolSet,
    TEXT_ONLY_MODALITIES,
} from '@core-ai/core-ai';
import { toAsyncIterable } from '@core-ai/testing';

import {
    createGenerateRequest,
    createStructuredOutputOptions,
    convertMessages,
    convertToolChoice,
    convertTools,
    getStructuredOutputToolName,
    mapGenerateResponse,
    transformStream,
} from './chat-adapter.ts';
import { getMistralModelCapabilities } from './model-capabilities.ts';

describe('convertMessages', () => {
    it('should convert system and user text messages', () => {
        const messages: Message[] = [
            { role: 'system', content: 'You are helpful.' },
            { role: 'user', content: 'Hello' },
        ];

        expect(convertMessages(messages)).toEqual([
            { role: 'system', content: 'You are helpful.' },
            { role: 'user', content: 'Hello' },
        ]);
    });

    it('should ignore system message metadata', () => {
        const messages: Message[] = [
            {
                role: 'system',
                content: 'You are helpful.',
                metadata: { classification: 'public' },
            },
            { role: 'user', content: 'Hello' },
        ];

        expect(convertMessages(messages)).toEqual([
            { role: 'system', content: 'You are helpful.' },
            { role: 'user', content: 'Hello' },
        ]);
    });

    it('should convert user image and file content', () => {
        const messages: Message[] = [
            {
                role: 'user',
                content: [
                    {
                        type: 'text',
                        text: 'Analyze this',
                        metadata: { classification: 'public' },
                    },
                    {
                        type: 'image',
                        source: {
                            type: 'url',
                            url: 'https://example.com/image.png',
                        },
                    },
                    {
                        type: 'file',
                        data: 'base64-file',
                        mimeType: 'application/pdf',
                        filename: 'document.pdf',
                    },
                ],
            },
        ];

        expect(convertMessages(messages)).toEqual([
            {
                role: 'user',
                content: [
                    { type: 'text', text: 'Analyze this' },
                    {
                        type: 'image_url',
                        imageUrl: {
                            url: 'https://example.com/image.png',
                        },
                    },
                    {
                        type: 'document_url',
                        documentUrl: 'data:application/pdf;base64,base64-file',
                        documentName: 'document.pdf',
                    },
                ],
            },
        ]);
    });

    it('should convert assistant tool calls', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'tool-call',
                        toolCall: {
                            id: 'tc_1',
                            name: 'search',
                            arguments: { query: 'weather' },
                            metadata: { transformed: true },
                        },
                    },
                ],
            },
        ];

        expect(convertMessages(messages)).toEqual([
            {
                role: 'assistant',
                content: null,
                toolCalls: [
                    {
                        id: 'tc_1',
                        type: 'function',
                        function: {
                            name: 'search',
                            arguments: { query: 'weather' },
                        },
                    },
                ],
            },
        ]);
    });

    it('should convert tool result messages', () => {
        const messages: Message[] = [
            {
                role: 'tool',
                toolCallId: 'tc_1',
                content: 'Sunny',
                metadata: { validated: true },
            },
        ];

        expect(convertMessages(messages)).toEqual([
            {
                role: 'tool',
                toolCallId: 'tc_1',
                content: 'Sunny',
            },
        ]);
    });
});

describe('convertTools', () => {
    it('should convert tool schema to mistral tool format', () => {
        const tools: ToolSet = {
            search: defineTool({
                name: 'search',
                description: 'Search the web',
                parameters: z.object({
                    query: z.string(),
                }),
            }),
        };

        const result = convertTools(tools);
        expect(result[0]?.type).toBe('function');
        expect(result[0]?.function.name).toBe('search');
        expect(result[0]?.function.description).toBe('Search the web');
        expect(result[0]?.function.parameters).toMatchObject({
            type: 'object',
            properties: {
                query: { type: 'string' },
            },
        });
    });

    it('should never serialize a strict field on the Mistral wire', () => {
        const parameters = z.object({ query: z.string() });
        const tools: ToolSet = {
            provider_default: defineTool({
                name: 'provider_default',
                description: 'Use the provider default',
                parameters,
            }),
            standard: defineTool({
                name: 'standard',
                description: 'Explicitly non-strict',
                parameters,
                strict: false,
            }),
        };

        expect(convertTools(tools)).toEqual([
            {
                type: 'function',
                function: {
                    name: 'provider_default',
                    description: 'Use the provider default',
                    parameters: {
                        $schema: 'https://json-schema.org/draft/2020-12/schema',
                        type: 'object',
                        properties: {
                            query: { type: 'string' },
                        },
                        required: ['query'],
                    },
                },
            },
            {
                type: 'function',
                function: {
                    name: 'standard',
                    description: 'Explicitly non-strict',
                    parameters: {
                        $schema: 'https://json-schema.org/draft/2020-12/schema',
                        type: 'object',
                        properties: {
                            query: { type: 'string' },
                        },
                        required: ['query'],
                    },
                },
            },
        ]);
    });

    it.each([
        'mistral-small-latest',
        'mistral-large-latest',
        'mistral-medium-latest',
        'codestral-latest',
        'self-hosted-model',
    ])('should reject explicit strict mode for unverified %s', (modelId) => {
        try {
            createGenerateRequest(modelId, {
                messages: [{ role: 'user', content: 'Search' }],
                tools: {
                    search: defineTool({
                        name: 'search',
                        description: 'Search',
                        strict: true,
                        parameters: z.object({
                            query: z.string(),
                        }),
                    }),
                },
            });
            expect.unreachable('expected strict tool validation to fail');
        } catch (error) {
            expect(error).toBeInstanceOf(ToolSchemaStrictnessError);
            expect(error).toMatchObject({
                providerId: 'mistral',
                modelId,
                toolNames: ['search'],
                reason: 'unsupported',
            });
        }
    });

    it('should accept explicitly non-strict tools for any model', () => {
        const request = createGenerateRequest('mistral-large-latest', {
            messages: [{ role: 'user', content: 'Search' }],
            tools: {
                search: defineTool({
                    name: 'search',
                    description: 'Search',
                    strict: false,
                    parameters: z.object({
                        query: z.string(),
                    }),
                }),
            },
        });

        const tool = request.tools?.[0];
        expect(tool?.type).toBe('function');
        if (!tool || tool.type !== 'function') {
            throw new Error('expected a function tool');
        }
        expect(tool.function).not.toHaveProperty('strict');
    });
});

describe('convertToolChoice', () => {
    it('should pass through string choices', () => {
        expect(convertToolChoice('auto')).toBe('auto');
        expect(convertToolChoice('none')).toBe('none');
        expect(convertToolChoice('required')).toBe('required');
    });

    it('should convert specific tool choice', () => {
        expect(
            convertToolChoice({
                type: 'tool',
                toolName: 'search',
            })
        ).toEqual({
            type: 'function',
            function: { name: 'search' },
        });
    });
});

describe('structured output helpers', () => {
    it('should create tool-based generate options for structured output', () => {
        const schema = z.object({
            city: z.string(),
            temperatureC: z.number(),
        });

        const result = createStructuredOutputOptions({
            messages: [{ role: 'user', content: 'Return weather as JSON' }],
            schema,
            schemaName: 'weather_schema',
            schemaDescription: 'Structured weather output',
            maxTokens: 256,
        });

        expect(result.toolChoice).toEqual({
            type: 'tool',
            toolName: 'weather_schema',
        });
        expect(result.tools).toMatchObject({
            structured_output: {
                name: 'weather_schema',
                description: 'Structured weather output',
            },
        });

        const request = createGenerateRequest('mistral-small-latest', result);
        const structuredTool = request.tools?.[0];
        expect(structuredTool?.type).toBe('function');
        if (!structuredTool || structuredTool.type !== 'function') {
            throw new Error('expected a function tool');
        }
        expect(structuredTool.function).not.toHaveProperty('strict');
        expect(structuredTool.function.parameters).toHaveProperty('$schema');
    });

    it('should derive default structured output tool name', () => {
        const schema = z.object({
            ok: z.boolean(),
        });

        expect(
            getStructuredOutputToolName({
                messages: [{ role: 'user', content: 'json' }],
                schema,
            })
        ).toBe('core_ai_generate_object');
    });
});

describe('image input', () => {
    const messages: Message[] = [
        {
            role: 'user',
            content: [
                {
                    type: 'image',
                    source: {
                        type: 'url',
                        url: 'https://example.com/photo.png',
                    },
                },
            ],
        },
    ];

    it('should reject images for text-only models', () => {
        expect(() =>
            createGenerateRequest('codestral-latest', { messages })
        ).toThrowError(ValidationError);
    });

    it('should accept images for vision models', () => {
        expect(() =>
            createGenerateRequest('pixtral-12b-2409', { messages })
        ).not.toThrow();
    });

    it('should honor capabilities supplied by a wrapping provider', () => {
        const textOnly = {
            ...getMistralModelCapabilities('pixtral-12b-2409'),
            modalities: TEXT_ONLY_MODALITIES,
        };

        expect(() =>
            createGenerateRequest(
                'pixtral-12b-2409',
                { messages },
                {
                    capabilities: textOnly,
                }
            )
        ).toThrowError(ValidationError);
    });

    it('should reject audio before converting it as a document', () => {
        const audioMessages: Message[] = [
            {
                role: 'user',
                content: [
                    {
                        type: 'audio',
                        source: {
                            type: 'base64',
                            mediaType: 'audio/wav',
                            data: 'base64-audio',
                        },
                    },
                ],
            },
        ];

        expect(() =>
            createGenerateRequest('mistral-large-latest', {
                messages: audioMessages,
            })
        ).toThrowError(/input modality: audio/);
    });
});

describe('reasoning support', () => {
    it('should replay native mistral reasoning as a thinking chunk', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'reasoning',
                        text: 'thoughts',
                        providerMetadata: { mistral: {} },
                    },
                    {
                        type: 'text',
                        text: 'answer',
                        metadata: { annotation: 'safe' },
                    },
                ],
            },
        ];

        expect(convertMessages(messages)).toEqual([
            {
                role: 'assistant',
                content: [
                    {
                        type: 'thinking',
                        thinking: [{ type: 'text', text: 'thoughts' }],
                    },
                    { type: 'text', text: 'answer' },
                ],
            },
        ]);
    });

    it('should preserve cross-provider reasoning as <thinking> text', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'reasoning',
                        text: 'thoughts',
                        providerMetadata: {
                            anthropic: { signature: 'sig123' },
                        },
                    },
                    { type: 'text', text: 'answer' },
                ],
            },
        ];

        expect(convertMessages(messages)).toEqual([
            {
                role: 'assistant',
                content: [
                    { type: 'text', text: '<thinking>thoughts</thinking>' },
                    { type: 'text', text: 'answer' },
                ],
            },
        ]);
    });

    it('should preserve reasoning without provider metadata as <thinking> text', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'reasoning',
                        text: 'thoughts',
                        metadata: { internal: true },
                    },
                    { type: 'text', text: 'answer' },
                ],
            },
        ];

        expect(convertMessages(messages)).toEqual([
            {
                role: 'assistant',
                content: [
                    { type: 'text', text: '<thinking>thoughts</thinking>' },
                    { type: 'text', text: 'answer' },
                ],
            },
        ]);
    });

    it('should preserve foreign reasoning as <thinking> text for non-reasoning models', () => {
        const request = createGenerateRequest('codestral-latest', {
            messages: [
                {
                    role: 'assistant',
                    parts: [
                        {
                            type: 'reasoning',
                            text: 'thoughts',
                            providerMetadata: {
                                anthropic: { signature: 'sig123' },
                            },
                        },
                        { type: 'text', text: 'answer' },
                    ],
                },
                {
                    role: 'assistant',
                    parts: [
                        {
                            type: 'reasoning',
                            text: 'thoughts only',
                            providerMetadata: {
                                anthropic: { signature: 'sig456' },
                            },
                        },
                    ],
                },
                { role: 'user', content: 'Continue' },
            ],
        });

        expect(request.messages).toEqual([
            {
                role: 'assistant',
                content: [
                    { type: 'text', text: '<thinking>thoughts</thinking>' },
                    { type: 'text', text: 'answer' },
                ],
            },
            {
                role: 'assistant',
                content: [
                    {
                        type: 'text',
                        text: '<thinking>thoughts only</thinking>',
                    },
                ],
            },
            { role: 'user', content: 'Continue' },
        ]);
    });

    it('should preserve native mistral reasoning as <thinking> text for non-reasoning models', () => {
        const request = createGenerateRequest('codestral-latest', {
            messages: [
                {
                    role: 'assistant',
                    parts: [
                        {
                            type: 'reasoning',
                            text: 'thoughts',
                            providerMetadata: { mistral: {} },
                        },
                        { type: 'text', text: 'answer' },
                    ],
                },
                { role: 'user', content: 'Continue' },
            ],
        });

        expect(request.messages).toEqual([
            {
                role: 'assistant',
                content: [
                    { type: 'text', text: '<thinking>thoughts</thinking>' },
                    { type: 'text', text: 'answer' },
                ],
            },
            { role: 'user', content: 'Continue' },
        ]);
    });

    it.each([
        'magistral-medium-latest',
        'mistral-large-2512',
        'mistral-small-2506',
        'mistral-medium-2508',
        'codestral-latest',
    ])('should accept reasoning config as a no-op for %s', (modelId) => {
        const request = createGenerateRequest(modelId, {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'high' },
            maxTokens: 256,
        });

        expect(request).toMatchObject({
            model: modelId,
            maxTokens: 256,
            messages: [{ role: 'user', content: 'Hi' }],
        });
        expect(request).not.toHaveProperty('reasoningEffort');
    });

    it.each([
        ['mistral-small-latest', 'minimal', 'none'],
        ['mistral-small-2603', 'low', 'none'],
        ['mistral-medium-3-5', 'medium', 'high'],
        ['mistral-medium-latest', 'high', 'high'],
        ['mistral-large-4', 'minimal', 'low'],
        ['mistral-large-4', 'low', 'low'],
        ['mistral-large-4', 'medium', 'medium'],
        ['mistral-large-4', 'max', 'high'],
        ['mistral-large-4-0', 'high', 'high'],
        ['mistral-large-latest', 'minimal', 'low'],
        ['zai-glm-5-3', 'minimal', 'low'],
        ['zai-glm-5-3', 'low', 'low'],
        ['zai-glm-latest', 'medium', 'low'],
        ['zai-glm-5', 'high', 'high'],
        ['zai-glm-5-2', 'max', 'max'],
        ['mistral-5-flash', 'minimal', 'low'],
        ['mistral-5-0-flash', 'high', 'high'],
        ['mistral-5-nano', 'medium', 'low'],
        ['mistral-5-0-nano', 'max', 'max'],
    ] as const)(
        'should map reasoning effort for %s (%s -> %s)',
        (modelId, effort, reasoningEffort) => {
            const request = createGenerateRequest(modelId, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort },
            });

            expect(request.reasoningEffort).toBe(reasoningEffort);
        }
    );

    it('should omit reasoning_effort when reasoning is not configured', () => {
        const request = createGenerateRequest('mistral-small-latest', {
            messages: [{ role: 'user', content: 'Hi' }],
        });

        expect(request).not.toHaveProperty('reasoningEffort');
    });

    it('should replay native reasoning for adjustable models', () => {
        const request = createGenerateRequest('mistral-small-2603', {
            messages: [
                {
                    role: 'assistant',
                    parts: [
                        {
                            type: 'reasoning',
                            text: 'thoughts',
                            providerMetadata: { mistral: {} },
                        },
                        { type: 'text', text: 'answer' },
                    ],
                },
            ],
        });

        expect(request.messages).toEqual([
            {
                role: 'assistant',
                content: [
                    {
                        type: 'thinking',
                        thinking: [{ type: 'text', text: 'thoughts' }],
                    },
                    { type: 'text', text: 'answer' },
                ],
            },
        ]);
    });

    it('should map namespaced mistral provider options', () => {
        const request = createGenerateRequest('mistral-large-latest', {
            messages: [{ role: 'user', content: 'Hi' }],
            providerOptions: {
                mistral: {
                    stopSequences: ['END'],
                    frequencyPenalty: 0.2,
                    presencePenalty: 0.1,
                },
            },
        });

        expect(request).toMatchObject({
            stop: ['END'],
            frequencyPenalty: 0.2,
            presencePenalty: 0.1,
        });
    });

    it('should reject invalid mistral provider options', () => {
        const invalidProviderOptions = {
            mistral: { stopSequences: [42] },
        } as unknown as GenerateOptions['providerOptions'];

        expect(() =>
            createGenerateRequest('mistral-large-latest', {
                messages: [{ role: 'user', content: 'Hi' }],
                providerOptions: invalidProviderOptions,
            })
        ).toThrowError(/expected string/);
    });

    it('should reject null mistral provider options', () => {
        const invalidProviderOptions = {
            mistral: null,
        } as unknown as GenerateOptions['providerOptions'];

        expect(() =>
            createGenerateRequest('mistral-large-latest', {
                messages: [{ role: 'user', content: 'Hi' }],
                providerOptions: invalidProviderOptions,
            })
        ).toThrowError(/expected object, received null/);
    });

    it('should extract reasoning parts from thinking content chunks', () => {
        const response = asChatCompletionResponse({
            choices: [
                {
                    index: 0,
                    finishReason: 'stop',
                    message: {
                        role: 'assistant',
                        content: [
                            {
                                type: 'thinking',
                                thinking: [{ text: 'step-by-step' }],
                            },
                            {
                                type: 'text',
                                text: 'answer',
                            },
                        ],
                        toolCalls: null,
                    },
                },
            ],
            usage: {
                promptTokens: 10,
                completionTokens: 3,
                totalTokens: 13,
            },
        });

        const result = mapGenerateResponse(response);
        expect(result.reasoning).toBe('step-by-step');
        expect(result.content).toBe('answer');
        expect(result.parts[0]).toEqual({
            type: 'reasoning',
            text: 'step-by-step',
            providerMetadata: { mistral: {} },
        });
    });

    it('should emit reasoning events for thinking stream chunks', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<CompletionEvent>([
                asCompletionEvent({
                    choices: [
                        {
                            index: 0,
                            finishReason: null,
                            delta: {
                                content: [
                                    {
                                        type: 'thinking',
                                        thinking: [{ text: 'reason ' }],
                                    },
                                ],
                            },
                        },
                    ],
                }),
                asCompletionEvent({
                    choices: [
                        {
                            index: 0,
                            finishReason: 'stop',
                            delta: {
                                content: [
                                    {
                                        type: 'text',
                                        text: 'answer',
                                    },
                                ],
                            },
                        },
                    ],
                    usage: {
                        promptTokens: 10,
                        completionTokens: 2,
                        totalTokens: 12,
                    },
                }),
            ])
        )) {
            events.push(event);
        }

        expect(events.map((event) => event.type)).toContain('reasoning-start');
        expect(events.map((event) => event.type)).toContain('reasoning-delta');
        expect(events.map((event) => event.type)).toContain('reasoning-end');
    });

    it('should extract reasoning alongside tool calls from response', () => {
        const response = asChatCompletionResponse({
            choices: [
                {
                    index: 0,
                    finishReason: 'tool_calls',
                    message: {
                        role: 'assistant',
                        content: [
                            {
                                type: 'thinking',
                                thinking: [{ text: 'deciding which tool' }],
                            },
                        ],
                        toolCalls: [
                            {
                                id: 'tc_1',
                                type: 'function',
                                function: {
                                    name: 'search',
                                    arguments: '{"q":"test"}',
                                },
                            },
                        ],
                    },
                },
            ],
            usage: {
                promptTokens: 10,
                completionTokens: 5,
                totalTokens: 15,
            },
        });

        const result = mapGenerateResponse(response);
        expect(result.reasoning).toBe('deciding which tool');
        expect(result.toolCalls).toHaveLength(1);
        expect(result.toolCalls[0]).toMatchObject({ name: 'search' });
        expect(result.finishReason).toBe('tool-calls');
    });

    it('should emit reasoning-end before tool-call events in stream', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<CompletionEvent>([
                asCompletionEvent({
                    choices: [
                        {
                            index: 0,
                            finishReason: null,
                            delta: {
                                content: [
                                    {
                                        type: 'thinking',
                                        thinking: [{ text: 'reasoning' }],
                                    },
                                ],
                            },
                        },
                    ],
                }),
                asCompletionEvent({
                    choices: [
                        {
                            index: 0,
                            finishReason: 'tool_calls',
                            delta: {
                                toolCalls: [
                                    {
                                        id: 'tc_1',
                                        type: 'function',
                                        function: {
                                            name: 'search',
                                            arguments: '{"q":"test"}',
                                        },
                                    },
                                ],
                            },
                        },
                    ],
                    usage: {
                        promptTokens: 10,
                        completionTokens: 2,
                        totalTokens: 12,
                    },
                }),
            ])
        )) {
            events.push(event);
        }

        const types = events.map((e) => e.type);
        const reasoningEndIdx = types.indexOf('reasoning-end');
        const toolCallStartIdx = types.indexOf('tool-call-start');
        expect(reasoningEndIdx).toBeGreaterThan(-1);
        expect(toolCallStartIdx).toBeGreaterThan(reasoningEndIdx);
    });

    it('should close reasoning at end of stream when only thinking is present', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<CompletionEvent>([
                asCompletionEvent({
                    choices: [
                        {
                            index: 0,
                            finishReason: null,
                            delta: {
                                content: [
                                    {
                                        type: 'thinking',
                                        thinking: [{ text: 'only reasoning' }],
                                    },
                                ],
                            },
                        },
                    ],
                }),
                asCompletionEvent({
                    choices: [
                        {
                            index: 0,
                            finishReason: 'stop',
                            delta: {},
                        },
                    ],
                    usage: {
                        promptTokens: 10,
                        completionTokens: 1,
                        totalTokens: 11,
                    },
                }),
            ])
        )) {
            events.push(event);
        }

        expect(events.map((e) => e.type)).toEqual([
            'reasoning-start',
            'reasoning-delta',
            'reasoning-end',
            'finish',
        ]);
    });
});

function asChatCompletionResponse(
    value: Partial<ChatCompletionResponse>
): ChatCompletionResponse {
    return {
        id: 'chatcmpl-1',
        object: 'chat.completion',
        model: 'mistral-large-latest',
        usage: {
            promptTokens: 0,
            completionTokens: 0,
            totalTokens: 0,
        },
        created: Date.now(),
        choices: [],
        ...value,
    };
}

function asCompletionEvent(value: {
    choices: Array<{
        index: number;
        finishReason: string | null;
        delta: {
            content?:
                | string
                | null
                | Array<{
                      type: string;
                      text?: string;
                      thinking?: Array<{ text: string }>;
                  }>;
            toolCalls?: Array<{
                id?: string;
                type?: string;
                index?: number;
                function: {
                    name: string;
                    arguments: string;
                };
            }>;
        };
    }>;
    usage?: {
        promptTokens?: number;
        completionTokens?: number;
        totalTokens?: number;
    };
}): CompletionEvent {
    return {
        data: {
            id: 'chunk-1',
            model: 'mistral-large-latest',
            choices: value.choices as CompletionEvent['data']['choices'],
            ...(value.usage ? { usage: value.usage } : {}),
        },
    };
}

describe('prompt caching', () => {
    // The shape the SDK returns: it keeps the cache details untyped and under
    // their API name.
    const usage = {
        promptTokens: 100,
        completionTokens: 5,
        totalTokens: 105,
        prompt_tokens_details: { cached_tokens: 64 },
    };

    it('should send promptCacheKey', () => {
        const request = createGenerateRequest('mistral-large-latest', {
            messages: [{ role: 'user', content: 'Hi' }],
            providerOptions: { mistral: { promptCacheKey: 'conversation-1' } },
        });

        expect(request).toMatchObject({ promptCacheKey: 'conversation-1' });
    });

    it('should report cached tokens of a response', () => {
        const result = mapGenerateResponse(
            asChatCompletionResponse({
                choices: [
                    {
                        index: 0,
                        finishReason: 'stop',
                        message: { role: 'assistant', content: 'Hello!' },
                    },
                ],
                usage,
            })
        );

        expect(result.usage.inputTokens).toBe(100);
        expect(result.usage.inputTokenDetails.cacheReadTokens).toBe(64);
    });

    it('should report cached tokens of a stream', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<CompletionEvent>([
                asCompletionEvent({
                    choices: [
                        {
                            index: 0,
                            finishReason: 'stop',
                            delta: { content: 'Hello!' },
                        },
                    ],
                    usage,
                }),
            ])
        )) {
            events.push(event);
        }

        expect(events.at(-1)).toMatchObject({
            type: 'finish',
            usage: {
                inputTokens: 100,
                inputTokenDetails: { cacheReadTokens: 64 },
            },
        });
    });

    it('should report no cached tokens when the API omits the details', () => {
        const result = mapGenerateResponse(
            asChatCompletionResponse({
                usage: {
                    ...usage,
                    prompt_tokens_details: null,
                },
            })
        );

        expect(result.usage.inputTokenDetails.cacheReadTokens).toBe(0);
    });
});

describe('system message placement', () => {
    it('should keep a later system message in place', () => {
        const request = createGenerateRequest('mistral-large-latest', {
            messages: [
                { role: 'user', content: 'Hi' },
                {
                    role: 'assistant',
                    parts: [{ type: 'text', text: 'Hello!' }],
                },
                { role: 'system', content: 'Be brief.' },
                { role: 'user', content: 'How are you?' },
            ],
        });

        expect(request.messages).toHaveLength(4);
        expect(request.messages[2]).toEqual({
            role: 'system',
            content: 'Be brief.',
        });
    });
});
