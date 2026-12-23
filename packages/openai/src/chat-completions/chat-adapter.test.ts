import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
    createGenerateRequest as createGenerateRequestBase,
    createStreamRequest as createStreamRequestBase,
    convertMessages,
    convertToolChoice,
    convertTools,
    mapGenerateResponse,
    type OpenAIChatCompletionsAdapterOptions,
    transformStream,
} from './chat-adapter.ts';
import {
    ValidationError,
    defineTool,
    type GenerateOptions,
    type Message,
    type ModelCapabilities,
    TEXT_ONLY_MODALITIES,
    type ToolSet,
} from '@core-ai/core-ai';
import type { OpenAICompatRequestOptions } from '../provider-options.ts';
import { getOpenAIModelCapabilities } from '../model-capabilities.ts';
import {
    createStructuredOutputRequestOptions,
    getStructuredOutputName,
} from '../shared/structured-output.ts';
import type {
    ChatCompletion,
    ChatCompletionChunk,
} from 'openai/resources/chat/completions/completions';

const COMPATIBLE_REASONING_CAPABILITIES = {
    reasoning: {
        mode: 'optional',
        supportedEfforts: ['low', 'medium', 'high', 'max'],
        restrictsSamplingParams: false,
        supportedToolChoices: ['auto', 'none', 'required', 'tool'],
    },
    modalities: TEXT_ONLY_MODALITIES,
    tools: {
        strictSchemas: { supported: false },
        toolDiscovery: 'emulated',
    },
    messages: { systemPlacement: 'anywhere' },
} as const satisfies ModelCapabilities;

function createGenerateRequest(
    modelId: string,
    options: GenerateOptions,
    adapterOptions: OpenAIChatCompletionsAdapterOptions = {}
) {
    return createGenerateRequestBase(modelId, options, {
        capabilities: getOpenAIModelCapabilities(modelId),
        providerId: 'openai',
        ...adapterOptions,
    });
}

function createStreamRequest(
    modelId: string,
    options: GenerateOptions,
    adapterOptions: OpenAIChatCompletionsAdapterOptions = {}
) {
    return createStreamRequestBase(modelId, options, {
        capabilities: getOpenAIModelCapabilities(modelId),
        providerId: 'openai',
        ...adapterOptions,
    });
}

describe('convertMessages', () => {
    it('should convert a system message', () => {
        const messages: Message[] = [
            { role: 'system', content: 'You are helpful.' },
        ];

        expect(convertMessages(messages)).toEqual([
            { role: 'system', content: 'You are helpful.' },
        ]);
    });

    it('should ignore system message metadata', () => {
        const messages: Message[] = [
            {
                role: 'system',
                content: 'You are helpful.',
                metadata: { classification: 'public' },
            },
        ];

        expect(convertMessages(messages)).toEqual([
            { role: 'system', content: 'You are helpful.' },
        ]);
    });

    it('should convert a simple user message', () => {
        const messages: Message[] = [{ role: 'user', content: 'Hello' }];

        expect(convertMessages(messages)).toEqual([
            { role: 'user', content: 'Hello' },
        ]);
    });

    it('should convert a user message with image URL', () => {
        const messages: Message[] = [
            {
                role: 'user',
                content: [
                    {
                        type: 'text',
                        text: 'What is this?',
                        metadata: { classification: 'public' },
                    },
                    {
                        type: 'image',
                        source: {
                            type: 'url',
                            url: 'https://example.com/img.png',
                        },
                    },
                ],
            },
        ];

        expect(convertMessages(messages)).toEqual([
            {
                role: 'user',
                content: [
                    { type: 'text', text: 'What is this?' },
                    {
                        type: 'image_url',
                        image_url: { url: 'https://example.com/img.png' },
                    },
                ],
            },
        ]);
    });

    it('should convert a user message with a file', () => {
        const messages: Message[] = [
            {
                role: 'user',
                content: [
                    {
                        type: 'file',
                        data: 'base64-content',
                        mimeType: 'application/pdf',
                        filename: 'doc.pdf',
                    },
                ],
            },
        ];

        expect(convertMessages(messages)).toEqual([
            {
                role: 'user',
                content: [
                    {
                        type: 'file',
                        file: {
                            file_data: 'base64-content',
                            filename: 'doc.pdf',
                        },
                    },
                ],
            },
        ]);
    });

    it.each([
        ['audio/wav', 'wav'],
        ['audio/mp3', 'mp3'],
        ['audio/mpeg', 'mp3'],
    ] as const)(
        'should convert %s audio to input_audio with %s format',
        (mediaType, format) => {
            const messages: Message[] = [
                {
                    role: 'user',
                    content: [
                        {
                            type: 'audio',
                            source: {
                                type: 'base64',
                                mediaType,
                                data: 'base64-audio',
                            },
                        },
                    ],
                },
            ];

            expect(convertMessages(messages)).toEqual([
                {
                    role: 'user',
                    content: [
                        {
                            type: 'input_audio',
                            input_audio: {
                                data: 'base64-audio',
                                format,
                            },
                        },
                    ],
                },
            ]);
        }
    );

    it('should reject unsupported audio media types', () => {
        const messages: Message[] = [
            {
                role: 'user',
                content: [
                    {
                        type: 'audio',
                        source: {
                            type: 'base64',
                            mediaType: 'audio/flac',
                            data: 'base64-audio',
                        },
                    },
                ],
            },
        ];

        expect(() => convertMessages(messages)).toThrowError(ValidationError);
    });

    it('should convert an assistant message with tool calls', () => {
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
                tool_calls: [
                    {
                        id: 'tc_1',
                        type: 'function',
                        function: {
                            name: 'search',
                            arguments: '{"query":"weather"}',
                        },
                    },
                ],
            },
        ]);
    });

    it('should convert a tool result message', () => {
        const messages: Message[] = [
            {
                role: 'tool',
                toolCallId: 'tc_1',
                content: 'Sunny, 72F',
                metadata: { validated: true },
            },
        ];

        expect(convertMessages(messages)).toEqual([
            {
                role: 'tool',
                tool_call_id: 'tc_1',
                content: 'Sunny, 72F',
            },
        ]);
    });
});

describe('convertTools', () => {
    it('should convert a tool set to OpenAI format', () => {
        const tools: ToolSet = {
            search: defineTool({
                name: 'search',
                description: 'Search the web',
                parameters: z.object({
                    query: z.string(),
                }),
            }),
        };

        const result = convertTools(tools, {
            capabilities: getOpenAIModelCapabilities('gpt-5-mini'),
            modelId: 'gpt-5-mini',
            providerId: 'openai',
        });

        expect(result[0]?.type).toBe('function');
        const firstTool = result[0];
        expect(firstTool?.type).toBe('function');

        if (!firstTool || firstTool.type !== 'function') {
            throw new Error('Expected first tool to be a function tool');
        }

        expect(firstTool.function.name).toBe('search');
        expect(firstTool.function.description).toBe('Search the web');
        expect(firstTool.function.parameters).toMatchObject({
            type: 'object',
            properties: {
                query: { type: 'string' },
            },
        });
    });
});

describe('strict tool schemas', () => {
    const createTool = (strict?: boolean) => ({
        search: {
            name: 'search',
            description: 'Search',
            parameters: z.object({
                query: z.string(),
                limit: z.number().nullable(),
            }),
            ...(strict !== undefined ? { strict } : {}),
        },
    });

    it('should map strictness inside the Chat Completions function', () => {
        const strictFunction = createGenerateRequest('gpt-5-mini', {
            messages: [{ role: 'user', content: 'Hi' }],
            tools: createTool(true),
        }).tools?.[0]?.function;
        const nonStrictFunction = createGenerateRequest('gpt-5-mini', {
            messages: [{ role: 'user', content: 'Hi' }],
            tools: createTool(false),
        }).tools?.[0]?.function;
        const omittedFunction = createGenerateRequest('gpt-5-mini', {
            messages: [{ role: 'user', content: 'Hi' }],
            tools: createTool(),
        }).tools?.[0]?.function;

        expect(strictFunction).toMatchObject({
            name: 'search',
            strict: true,
            parameters: {
                required: ['query', 'limit'],
                additionalProperties: false,
            },
        });
        expect(strictFunction?.parameters).not.toHaveProperty('$schema');
        expect(nonStrictFunction).not.toHaveProperty('strict');
        expect(nonStrictFunction?.parameters).toHaveProperty('$schema');
        expect(nonStrictFunction?.parameters).not.toHaveProperty(
            'additionalProperties'
        );
        expect(omittedFunction).not.toHaveProperty('strict');
        expect(omittedFunction?.parameters).toEqual(
            nonStrictFunction?.parameters
        );
    });

    it('should reject strict tools whose schemas violate the contract', () => {
        expect(() =>
            createGenerateRequest('gpt-5-mini', {
                messages: [{ role: 'user', content: 'Hi' }],
                tools: {
                    search: {
                        name: 'search',
                        description: 'Search',
                        parameters: z.object({
                            limit: z.number().optional(),
                        }),
                        strict: true,
                    },
                },
            })
        ).toThrowError(/is optional and accepts neither null nor a default/);
    });

    it.each(['gpt-3.5-turbo', 'gpt-4-turbo', 'gpt-4o-2024-05-13'])(
        'should reject strict function tools on legacy Chat model %s',
        (modelId) => {
            expect(() =>
                createGenerateRequest(modelId, {
                    messages: [{ role: 'user', content: 'Hi' }],
                    tools: createTool(true),
                })
            ).toThrowError(/does not support per-tool strict schemas/);
        }
    );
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
    it('should create a JSON Schema response format', () => {
        const schema = z.object({
            city: z.string(),
            temperatureC: z.number(),
        });

        const request = createGenerateRequest(
            'gpt-5.6-luna',
            createStructuredOutputRequestOptions(
                {
                    messages: [
                        { role: 'user', content: 'Return weather as JSON' },
                    ],
                    schema,
                    schemaName: 'weather_schema',
                    schemaDescription: 'Structured weather output',
                    temperature: 0,
                    maxTokens: 128,
                },
                'openai'
            )
        );

        expect(request).toMatchObject({
            model: 'gpt-5.6-luna',
            response_format: {
                type: 'json_schema',
                json_schema: {
                    name: 'weather_schema',
                    description: 'Structured weather output',
                    strict: true,
                    schema: {
                        type: 'object',
                        required: ['city', 'temperatureC'],
                    },
                },
            },
            temperature: 0,
            max_completion_tokens: 128,
        });
        expect(request).not.toHaveProperty('tools');
        expect(request).not.toHaveProperty('tool_choice');
    });

    it('should create a forced tool request for compatible endpoints', () => {
        const request = createGenerateRequest(
            'qwen3-235b',
            createStructuredOutputRequestOptions(
                {
                    messages: [
                        { role: 'user', content: 'Return weather as JSON' },
                    ],
                    schema: z.object({
                        city: z.string(),
                        temperatureC: z.number(),
                    }),
                    schemaName: 'weather_schema',
                },
                'openai',
                'tool'
            )
        );

        expect(request).toMatchObject({
            tools: [
                {
                    type: 'function',
                    function: {
                        name: 'weather_schema',
                    },
                },
            ],
            tool_choice: {
                type: 'function',
                function: {
                    name: 'weather_schema',
                },
            },
        });
        expect(request).not.toHaveProperty('response_format');
    });

    it('should create a JSON object request for compatible endpoints', () => {
        const request = createGenerateRequest(
            'kimi-k2.7-code',
            createStructuredOutputRequestOptions(
                {
                    messages: [
                        {
                            role: 'system',
                            content: 'You are a weather assistant.',
                        },
                        { role: 'user', content: 'Return weather as JSON' },
                    ],
                    schema: z.object({
                        city: z.string(),
                        temperatureC: z.number(),
                    }),
                    schemaName: 'weather_schema',
                },
                'openai',
                'json-object'
            ),
            {
                maxTokensParameter: 'max_tokens',
            }
        );

        expect(request).toMatchObject({
            response_format: {
                type: 'json_object',
            },
            messages: [
                {
                    role: 'system',
                    content: 'You are a weather assistant.',
                },
                {
                    role: 'system',
                    content: expect.stringContaining('weather_schema'),
                },
                { role: 'user', content: 'Return weather as JSON' },
            ],
        });
        expect(request).not.toHaveProperty('tools');
        expect(request).not.toHaveProperty('tool_choice');
    });

    it('should derive the default structured output name', () => {
        const schema = z.object({
            ok: z.boolean(),
        });

        expect(
            getStructuredOutputName({
                messages: [{ role: 'user', content: 'json' }],
                schema,
            })
        ).toBe('core_ai_generate_object');
    });
});

describe('max tokens parameter', () => {
    const messages: Message[] = [{ role: 'user', content: 'Hi' }];

    it('should send max_completion_tokens for known OpenAI reasoning models', () => {
        const request = createGenerateRequest('gpt-5-mini', {
            messages,
            maxTokens: 256,
        });

        expect(request).toMatchObject({ max_completion_tokens: 256 });
        expect(request).not.toHaveProperty('max_tokens');
    });

    it('should send max_completion_tokens for date-suffixed reasoning model ids', () => {
        const request = createGenerateRequest('gpt-5-mini-2025-08-07', {
            messages,
            maxTokens: 64,
        });

        expect(request).toMatchObject({ max_completion_tokens: 64 });
        expect(request).not.toHaveProperty('max_tokens');
    });

    it('should send max_tokens for unknown model ids', () => {
        const request = createGenerateRequest('qwen3-235b', {
            messages,
            maxTokens: 256,
        });

        expect(request).toMatchObject({ max_tokens: 256 });
        expect(request).not.toHaveProperty('max_completion_tokens');
    });

    it('should honor a provider default of max_completion_tokens', () => {
        const request = createStreamRequest(
            'custom-gateway-model',
            {
                messages,
                maxTokens: 128,
            },
            { maxTokensParameter: 'max_completion_tokens' }
        );

        expect(request).toMatchObject({ max_completion_tokens: 128 });
        expect(request).not.toHaveProperty('max_tokens');
    });

    it('should honor a provider default of max_tokens', () => {
        const request = createGenerateRequest(
            'gpt-5.2',
            {
                messages,
                maxTokens: 128,
            },
            { maxTokensParameter: 'max_tokens' }
        );

        expect(request).toMatchObject({ max_tokens: 128 });
        expect(request).not.toHaveProperty('max_completion_tokens');
    });

    it('should omit both fields when maxTokens is not set', () => {
        const request = createGenerateRequest('gpt-5-mini', { messages });

        expect(request).not.toHaveProperty('max_tokens');
        expect(request).not.toHaveProperty('max_completion_tokens');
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
            createGenerateRequest('gpt-3.5-turbo', { messages })
        ).toThrowError(ValidationError);
        expect(() =>
            createStreamRequest('gpt-3.5-turbo', { messages })
        ).toThrowError(ValidationError);
    });

    it('should accept images for vision models', () => {
        expect(() =>
            createGenerateRequest('gpt-4o-mini', { messages })
        ).not.toThrow();
    });

    it('should accept images for unknown models', () => {
        expect(() =>
            createGenerateRequest('qwen3-235b', { messages })
        ).not.toThrow();
    });
});

describe('audio input', () => {
    const messages: Message[] = [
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

    it.each([
        'gpt-audio-1.5',
        'gpt-audio',
        'gpt-audio-mini',
        'gpt-4o-audio-preview',
        'gpt-4o-mini-audio-preview',
    ])('should accept audio for %s', (modelId) => {
        expect(() =>
            createGenerateRequest(modelId, { messages })
        ).not.toThrow();
    });

    it.each(['gpt-4o', 'custom-model'])(
        'should reject audio for %s',
        (modelId) => {
            expect(() =>
                createGenerateRequest(modelId, { messages })
            ).toThrowError(ValidationError);
        }
    );
});

describe('reasoning token accounting', () => {
    const usage = {
        prompt_tokens: 10,
        completion_tokens: 3,
        total_tokens: 15,
        completion_tokens_details: {
            reasoning_tokens: 2,
        },
    };

    function createResponse() {
        return asChatCompletion({
            choices: [
                {
                    index: 0,
                    finish_reason: 'stop',
                    logprobs: null,
                    message: {
                        role: 'assistant',
                        content: 'answer',
                        refusal: null,
                    },
                },
            ],
            usage,
        });
    }

    it('should treat reasoning tokens as included in completion tokens by default', () => {
        const result = mapGenerateResponse(createResponse());

        expect(result.usage.outputTokens).toBe(3);
        expect(result.usage.outputTokenDetails.reasoningTokens).toBe(2);
    });

    it('should add separately reported reasoning tokens to outputTokens', () => {
        const result = mapGenerateResponse(createResponse(), {
            reasoningTokenAccounting: 'separate',
        });

        expect(result.usage.outputTokens).toBe(5);
        expect(result.usage.outputTokenDetails.reasoningTokens).toBe(2);
    });

    it('should add separately reported reasoning tokens to streamed outputTokens', async () => {
        const events = await collectEvents(
            transformStream(
                toAsyncIterable([
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: 'stop',
                                delta: { content: 'answer' },
                            },
                        ],
                    }),
                    asChunk({ choices: [], usage }),
                ]),
                { reasoningTokenAccounting: 'separate' }
            )
        );

        const finish = events.find((event) => event.type === 'finish');
        expect(finish).toMatchObject({
            usage: {
                outputTokens: 5,
                outputTokenDetails: { reasoningTokens: 2 },
            },
        });
    });
});

describe('finish reason with tool calls', () => {
    it('should finish with tool-calls when a server reports stop for tool calls', () => {
        const result = mapGenerateResponse(
            asChatCompletion({
                choices: [
                    {
                        index: 0,
                        finish_reason: 'stop',
                        logprobs: null,
                        message: {
                            role: 'assistant',
                            content: null,
                            refusal: null,
                            tool_calls: [
                                {
                                    id: 'call_1',
                                    type: 'function',
                                    function: {
                                        name: 'search',
                                        arguments: '{"query":"weather"}',
                                    },
                                },
                            ],
                        },
                    },
                ],
            })
        );

        expect(result.finishReason).toBe('tool-calls');
    });

    it('should end streamed tool calls when a server reports stop', async () => {
        const events = await collectEvents(
            transformStream(
                toAsyncIterable([
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: {
                                    tool_calls: [
                                        {
                                            index: 0,
                                            id: 'call_1',
                                            function: {
                                                name: 'search',
                                                arguments:
                                                    '{"query":"weather"}',
                                            },
                                        },
                                    ],
                                },
                            },
                        ],
                    }),
                    asChunk({
                        choices: [
                            { index: 0, finish_reason: 'stop', delta: {} },
                        ],
                    }),
                ])
            )
        );

        expect(events.slice(-2)).toEqual([
            {
                type: 'tool-call-end',
                toolCall: {
                    id: 'call_1',
                    name: 'search',
                    arguments: { query: 'weather' },
                },
            },
            expect.objectContaining({
                type: 'finish',
                finishReason: 'tool-calls',
            }),
        ]);
    });

    it('should not end streamed tool calls on an unrecognized finish reason', async () => {
        const events = await collectEvents(
            transformStream(
                toAsyncIterable([
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: {
                                    tool_calls: [
                                        {
                                            index: 0,
                                            id: 'call_1',
                                            function: {
                                                name: 'search',
                                                arguments: '{"query":',
                                            },
                                        },
                                    ],
                                },
                            },
                        ],
                    }),
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: 'abort' as 'stop',
                                delta: {},
                            },
                        ],
                    }),
                ])
            )
        );

        expect(events.map((event) => event.type)).not.toContain(
            'tool-call-end'
        );
        expect(events.at(-1)).toMatchObject({
            type: 'finish',
            finishReason: 'unknown',
        });
    });

    it('should start a streamed tool call before its first delta', async () => {
        const events = await collectEvents(
            transformStream(
                toAsyncIterable([
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: {
                                    tool_calls: [
                                        {
                                            index: 0,
                                            id: 'call_1',
                                            function: {
                                                name: 'search',
                                                arguments: '{"query":"a"}',
                                            },
                                        },
                                    ],
                                },
                            },
                        ],
                    }),
                ])
            )
        );

        expect(events.slice(0, 2)).toEqual([
            {
                type: 'tool-call-start',
                toolCallId: 'call_1',
                toolName: 'search',
            },
            {
                type: 'tool-call-delta',
                toolCallId: 'call_1',
                argumentsDelta: '{"query":"a"}',
            },
        ]);
    });

    it('should start a streamed tool call once a later chunk names it', async () => {
        const events = await collectEvents(
            transformStream(
                toAsyncIterable([
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: {
                                    tool_calls: [
                                        {
                                            index: 0,
                                            id: 'call_1',
                                            function: {
                                                arguments: '{"query":',
                                            },
                                        },
                                    ],
                                },
                            },
                        ],
                    }),
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: {
                                    tool_calls: [
                                        {
                                            index: 0,
                                            id: 'call_late',
                                            function: {
                                                name: 'search',
                                                arguments: '"a"',
                                            },
                                        },
                                    ],
                                },
                            },
                        ],
                    }),
                    // A changed id or name after the start does not apply.
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: {
                                    tool_calls: [
                                        {
                                            index: 0,
                                            id: 'call_other',
                                            function: {
                                                name: 'other',
                                                arguments: '}',
                                            },
                                        },
                                    ],
                                },
                            },
                        ],
                    }),
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: 'tool_calls',
                                delta: {},
                            },
                        ],
                    }),
                ])
            )
        );

        expect(events.slice(0, 4)).toEqual([
            {
                type: 'tool-call-start',
                toolCallId: 'call_late',
                toolName: 'search',
            },
            {
                type: 'tool-call-delta',
                toolCallId: 'call_late',
                argumentsDelta: '{"query":"a"',
            },
            {
                type: 'tool-call-delta',
                toolCallId: 'call_late',
                argumentsDelta: '}',
            },
            {
                type: 'tool-call-end',
                toolCall: {
                    id: 'call_late',
                    name: 'search',
                    arguments: { query: 'a' },
                },
            },
        ]);
    });

    it('should start an unnamed tool call before ending it', async () => {
        const events = await collectEvents(
            transformStream(
                toAsyncIterable([
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: {
                                    tool_calls: [
                                        {
                                            index: 0,
                                            id: 'call_1',
                                            function: { arguments: '{"a":' },
                                        },
                                    ],
                                },
                            },
                        ],
                    }),
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: {
                                    tool_calls: [
                                        {
                                            index: 0,
                                            function: { arguments: '1}' },
                                        },
                                    ],
                                },
                            },
                        ],
                    }),
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: 'tool_calls',
                                delta: {},
                            },
                        ],
                    }),
                ])
            )
        );

        // Nothing is emitted until the end, then the buffered arguments once.
        expect(events.slice(0, 3)).toEqual([
            { type: 'tool-call-start', toolCallId: 'call_1', toolName: '' },
            {
                type: 'tool-call-delta',
                toolCallId: 'call_1',
                argumentsDelta: '{"a":1}',
            },
            {
                type: 'tool-call-end',
                toolCall: { id: 'call_1', name: '', arguments: { a: 1 } },
            },
        ]);
    });

    it('should keep length for truncated tool calls', () => {
        const result = mapGenerateResponse(
            asChatCompletion({
                choices: [
                    {
                        index: 0,
                        finish_reason: 'length',
                        logprobs: null,
                        message: {
                            role: 'assistant',
                            content: null,
                            refusal: null,
                            tool_calls: [
                                {
                                    id: 'call_1',
                                    type: 'function',
                                    function: {
                                        name: 'search',
                                        arguments: '{"query":',
                                    },
                                },
                            ],
                        },
                    },
                ],
            })
        );

        expect(result.finishReason).toBe('length');
    });
});

describe('cache write tokens', () => {
    type PromptTokenDetails = NonNullable<
        NonNullable<ChatCompletion['usage']>['prompt_tokens_details']
    >;

    function createResponse(promptTokensDetails: PromptTokenDetails) {
        return asChatCompletion({
            choices: [
                {
                    index: 0,
                    finish_reason: 'stop',
                    logprobs: null,
                    message: {
                        role: 'assistant',
                        content: 'answer',
                        refusal: null,
                    },
                },
            ],
            usage: {
                prompt_tokens: 100,
                completion_tokens: 8,
                total_tokens: 108,
                prompt_tokens_details: promptTokensDetails,
            },
        });
    }

    it('should map cache write tokens from prompt token details', () => {
        const result = mapGenerateResponse(
            createResponse({
                cached_tokens: 40,
                cache_write_tokens: 24,
            })
        );

        expect(result.usage).toEqual({
            inputTokens: 100,
            outputTokens: 8,
            inputTokenDetails: {
                cacheReadTokens: 40,
                cacheWriteTokens: 24,
            },
            outputTokenDetails: {},
        });
    });

    it('should map a missing prompt cache write field to zero', () => {
        const result = mapGenerateResponse(
            createResponse({ cached_tokens: 40 })
        );

        expect(result.usage.inputTokens).toBe(100);
        expect(result.usage.inputTokenDetails).toEqual({
            cacheReadTokens: 40,
            cacheWriteTokens: 0,
        });
    });

    it('should map cache write tokens from the streaming usage chunk', async () => {
        const events = await collectEvents(
            transformStream(
                toAsyncIterable([
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: 'stop',
                                delta: { content: 'answer' },
                            },
                        ],
                        usage: {
                            prompt_tokens: 90,
                            completion_tokens: 4,
                            total_tokens: 94,
                            prompt_tokens_details: {
                                cached_tokens: 30,
                                cache_write_tokens: 12,
                            },
                        },
                    }),
                ])
            )
        );

        expect(events.at(-1)).toEqual({
            type: 'finish',
            finishReason: 'stop',
            usage: {
                inputTokens: 90,
                outputTokens: 4,
                inputTokenDetails: {
                    cacheReadTokens: 30,
                    cacheWriteTokens: 12,
                },
                outputTokenDetails: {},
            },
        });
    });

    it('should map a missing streaming cache write field to zero', async () => {
        const events = await collectEvents(
            transformStream(
                toAsyncIterable([
                    asChunk({
                        choices: [],
                        usage: {
                            prompt_tokens: 90,
                            completion_tokens: 4,
                            total_tokens: 94,
                            prompt_tokens_details: {
                                cached_tokens: 30,
                            },
                        },
                    }),
                ])
            )
        );

        expect(events.at(-1)).toMatchObject({
            type: 'finish',
            usage: {
                inputTokens: 90,
                inputTokenDetails: {
                    cacheReadTokens: 30,
                    cacheWriteTokens: 0,
                },
            },
        });
    });
});

describe('reasoning support', () => {
    it('should fold reasoning parts into text content wrapped in <thinking> tags', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    { type: 'reasoning', text: 'thinking...' },
                    { type: 'text', text: 'answer' },
                    {
                        type: 'tool-call',
                        toolCall: {
                            id: 'tc_1',
                            name: 'search',
                            arguments: { query: 'weather' },
                        },
                    },
                ],
            },
        ];

        expect(convertMessages(messages)).toEqual([
            {
                role: 'assistant',
                content: '<thinking>thinking...</thinking>\n\nanswer',
                tool_calls: [
                    {
                        id: 'tc_1',
                        type: 'function',
                        function: {
                            name: 'search',
                            arguments: '{"query":"weather"}',
                        },
                    },
                ],
            },
        ]);
    });

    it('should round-trip provider-owned reasoning through a native field', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'reasoning',
                        text: 'thinking...',
                        providerMetadata: { kimi: {} },
                    },
                    { type: 'text', text: 'answer' },
                ],
            },
        ];

        expect(
            convertMessages(messages, {
                compatibility: true,
                reasoning: {
                    requestField: 'reasoning_content',
                    providerMetadataKey: 'kimi',
                },
            })
        ).toEqual([
            {
                role: 'assistant',
                reasoning_content: 'thinking...',
                content: 'answer',
            },
        ]);
    });

    it('should keep cross-provider reasoning in text fallback', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'reasoning',
                        text: 'other thought',
                        providerMetadata: { anthropic: {} },
                    },
                    { type: 'text', text: 'answer' },
                ],
            },
        ];

        expect(
            convertMessages(messages, {
                compatibility: true,
                reasoning: {
                    requestField: 'reasoning_content',
                    providerMetadataKey: 'kimi',
                },
            })
        ).toEqual([
            {
                role: 'assistant',
                content: '<thinking>other thought</thinking>\n\nanswer',
            },
        ]);
    });

    it('should map and clamp reasoning effort for supported models', () => {
        const request = createGenerateRequest('gpt-5.2', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'max' },
        });

        expect(request).toMatchObject({
            model: 'gpt-5.2',
            reasoning_effort: 'xhigh',
        });

        const clamped = createGenerateRequest('gpt-5.1', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'minimal' },
        });
        expect(clamped).toMatchObject({
            reasoning_effort: 'low',
        });
    });

    it.each([
        'gpt-6.3-astra',
        'gpt-6.2-astra',
        'gpt-6.2-sol',
        'gpt-6.1-sol',
        'gpt-6.1-terra',
        'gpt-6-astra',
    ])('should send max effort for %s', (modelId) => {
        const maxRequest = createGenerateRequest(modelId, {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'max' },
        });
        expect(maxRequest).toMatchObject({ reasoning_effort: 'max' });
    });

    it('should send max effort for passed-in models with nativeMaxEffort', () => {
        const request = createGenerateRequest(
            'compatible-model',
            {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'max' },
            },
            {
                capabilities: {
                    ...COMPATIBLE_REASONING_CAPABILITIES,
                    nativeMaxEffort: true,
                },
            }
        );
        expect(request).toMatchObject({ reasoning_effort: 'max' });
    });

    it('should send xhigh for passed-in models without nativeMaxEffort', () => {
        const request = createGenerateRequest(
            'compatible-model',
            {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'max' },
            },
            { capabilities: COMPATIBLE_REASONING_CAPABILITIES }
        );
        expect(request).toMatchObject({ reasoning_effort: 'xhigh' });
    });

    it('should keep max for built-in models passed without nativeMaxEffort', () => {
        const request = createGenerateRequest(
            'gpt-6-sol',
            {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'max' },
            },
            { capabilities: COMPATIBLE_REASONING_CAPABILITIES }
        );
        expect(request).toMatchObject({ reasoning_effort: 'max' });
    });

    it('should send xhigh for built-in models passed with nativeMaxEffort false', () => {
        const request = createGenerateRequest(
            'gpt-6-sol',
            {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'max' },
            },
            {
                capabilities: {
                    ...COMPATIBLE_REASONING_CAPABILITIES,
                    nativeMaxEffort: false,
                },
            }
        );
        expect(request).toMatchObject({ reasoning_effort: 'xhigh' });
    });

    it.each([
        'gpt-6.3-astra',
        'gpt-6.2-astra',
        'gpt-6.2-sol',
        'gpt-6.1-sol',
        'gpt-6.1-terra',
        'gpt-6-sol',
    ])('should clamp minimal effort to low for %s', (modelId) => {
        const clamped = createGenerateRequest(modelId, {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'minimal' },
        });
        expect(clamped).toMatchObject({ reasoning_effort: 'low' });
    });

    it.each([
        'gpt-6.3-astra',
        'gpt-6.2-astra',
        'gpt-6.2-sol',
        'gpt-6.1-sol',
        'gpt-6.1-terra',
        'gpt-6-luna',
    ])(
        'should reject sampling params for %s when reasoning stays enabled',
        (modelId) => {
            expect(() =>
                createGenerateRequest(modelId, {
                    messages: [{ role: 'user', content: 'Hi' }],
                    temperature: 0.2,
                })
            ).toThrowError(ValidationError);
        }
    );

    it.each([
        'gpt-6.3-astra',
        'gpt-6.2-astra',
        'gpt-6.2-sol',
        'gpt-6.1-sol',
        'gpt-6.1-terra',
        'gpt-6-astra',
    ])('should reject Chat Completions tools for %s', (modelId) => {
        expect(() =>
            createGenerateRequest(modelId, {
                messages: [{ role: 'user', content: 'Hi' }],
                tools: {
                    search: defineTool({
                        name: 'search',
                        description: 'Search',
                        parameters: z.object({ query: z.string() }),
                    }),
                },
            })
        ).toThrowError(/does not support tool calling on Chat Completions/);
    });

    it('should reject gpt-6.3-astra audio on Chat Completions', () => {
        expect(() =>
            createGenerateRequest('gpt-6.3-astra', {
                messages: [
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
                ],
            })
        ).toThrowError(/Responses API/);
    });

    it.each(['gpt-6-sol', 'gpt-6-luna', 'gpt-5.6-sol'])(
        'should leave Chat Completions tool requests unchanged for %s',
        (modelId) => {
            const request = createGenerateRequest(modelId, {
                messages: [{ role: 'user', content: 'Hi' }],
                tools: {
                    search: defineTool({
                        name: 'search',
                        description: 'Search',
                        parameters: z.object({ query: z.string() }),
                    }),
                },
            });

            expect(request).not.toHaveProperty('reasoning_effort');
            expect(request.tools).toHaveLength(1);
        }
    );

    it.each(['gpt-6-sol', 'gpt-6-luna', 'gpt-5.6-sol'])(
        'should forward reasoning with Chat Completions tools for %s',
        (modelId) => {
            const request = createGenerateRequest(modelId, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'low' },
                tools: {
                    search: defineTool({
                        name: 'search',
                        description: 'Search',
                        parameters: z.object({ query: z.string() }),
                    }),
                },
            });

            expect(request).toMatchObject({ reasoning_effort: 'low' });
            expect(request.tools).toHaveLength(1);
        }
    );

    it.each(['gpt-6-sol', 'gpt-6-luna'])(
        'should reject sampling params for Chat Completions tools when reasoning stays enabled on %s',
        (modelId) => {
            expect(() =>
                createGenerateRequest(modelId, {
                    messages: [{ role: 'user', content: 'Hi' }],
                    temperature: 0.2,
                    tools: {
                        search: defineTool({
                            name: 'search',
                            description: 'Search',
                            parameters: z.object({ query: z.string() }),
                        }),
                    },
                })
            ).toThrowError(ValidationError);
        }
    );

    it('should skip reasoning effort for unsupported models', () => {
        const request = createGenerateRequest('o1-mini', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'low' },
        });

        expect(request).not.toHaveProperty('reasoning_effort');
    });

    it('should validate restricted sampling params for GPT-5.1+ when reasoning is enabled', () => {
        expect(() =>
            createGenerateRequest('gpt-5.1', {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'medium' },
                temperature: 0.2,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('gpt-5.2', {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'medium' },
                topP: 0.9,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createGenerateRequest('o3', {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'medium' },
                temperature: 0.2,
                topP: 0.9,
            })
        ).not.toThrow();
    });

    it('should accept compat-only provider options in the openai namespace', () => {
        const compatOptions: OpenAICompatRequestOptions = {
            stopSequences: ['END'],
            frequencyPenalty: 0.1,
            presencePenalty: 0.2,
            seed: 42,
        };

        const request = createGenerateRequest('gpt-4o-mini', {
            messages: [{ role: 'user', content: 'Hi' }],
            providerOptions: {
                openai: compatOptions,
            },
        });

        expect(request).toMatchObject({
            stop: ['END'],
            frequency_penalty: 0.1,
            presence_penalty: 0.2,
            seed: 42,
        });
    });

    it('should reject responses-only include provider option in compat mode', () => {
        expect(() =>
            createGenerateRequest('gpt-4o-mini', {
                messages: [{ role: 'user', content: 'Hi' }],
                providerOptions: {
                    openai: {
                        include: ['reasoning.encrypted_content'],
                    },
                },
            })
        ).toThrowError(/unrecognized_keys/);
    });

    it('should map promptCacheKey to prompt_cache_key', () => {
        const request = createGenerateRequest('gpt-4o-mini', {
            messages: [{ role: 'user', content: 'Hi' }],
            providerOptions: { openai: { promptCacheKey: 'conversation-1' } },
        });

        expect(request).toMatchObject({ prompt_cache_key: 'conversation-1' });
    });

    it('should reject invalid compat provider options', () => {
        const invalidProviderOptions = {
            openai: { seed: 1.5 },
        } as unknown as GenerateOptions['providerOptions'];

        expect(() =>
            createGenerateRequest('gpt-4o-mini', {
                messages: [{ role: 'user', content: 'Hi' }],
                providerOptions: invalidProviderOptions,
            })
        ).toThrowError(/expected.*int/i);
    });

    it('should not extract reasoning text from generate responses (Chat Completions API does not expose it)', () => {
        const response = asChatCompletion({
            choices: [
                {
                    index: 0,
                    finish_reason: 'stop',
                    logprobs: null,
                    message: {
                        role: 'assistant',
                        content: 'final answer',
                        refusal: null,
                        tool_calls: [
                            {
                                id: 'tc_1',
                                type: 'function',
                                function: {
                                    name: 'search',
                                    arguments: '{"query":"weather"}',
                                },
                            },
                        ],
                    },
                },
            ],
            usage: {
                prompt_tokens: 10,
                completion_tokens: 5,
                total_tokens: 15,
                completion_tokens_details: {
                    reasoning_tokens: 2,
                },
            },
        });

        const result = mapGenerateResponse(response);

        expect(result.reasoning).toBeNull();
        expect(result.content).toBe('final answer');
        expect(result.parts).toEqual([
            { type: 'text', text: 'final answer' },
            {
                type: 'tool-call',
                toolCall: {
                    id: 'tc_1',
                    name: 'search',
                    arguments: { query: 'weather' },
                },
            },
        ]);
        expect(result.usage.outputTokenDetails.reasoningTokens).toBe(2);
    });

    it('should only extract nonstandard reasoning fields in compatibility mode', () => {
        const message = {
            role: 'assistant' as const,
            content: 'final answer',
            refusal: null,
            reasoning_content: 'preferred reasoning',
            reasoning: 'fallback reasoning',
        };
        const response = asChatCompletion({
            choices: [
                {
                    index: 0,
                    finish_reason: 'stop',
                    logprobs: null,
                    message,
                },
            ],
        });

        expect(mapGenerateResponse(response).reasoning).toBeNull();
        expect(
            mapGenerateResponse(response, { compatibility: true })
        ).toMatchObject({
            reasoning: 'preferred reasoning',
            parts: [
                { type: 'reasoning', text: 'preferred reasoning' },
                { type: 'text', text: 'final answer' },
            ],
        });
    });

    it('should tag native compatible reasoning with provider metadata', () => {
        const response = asChatCompletion({
            choices: [
                {
                    index: 0,
                    finish_reason: 'stop',
                    logprobs: null,
                    message: {
                        role: 'assistant',
                        content: 'final answer',
                        refusal: null,
                        reasoning_content: 'provider reasoning',
                    } as ChatCompletion['choices'][number]['message'],
                },
            ],
        });

        expect(
            mapGenerateResponse(response, {
                compatibility: true,
                reasoning: {
                    requestField: 'reasoning_content',
                    providerMetadataKey: 'kimi',
                },
            }).parts
        ).toEqual([
            {
                type: 'reasoning',
                text: 'provider reasoning',
                providerMetadata: { kimi: {} },
            },
            { type: 'text', text: 'final answer' },
        ]);
    });

    it('should emit compatible reasoning before text while streaming', async () => {
        const reasoningDelta = {
            content: null,
            reasoning_content: 'thinking',
        };
        const events = await collectEvents(
            transformStream(
                toAsyncIterable([
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: reasoningDelta,
                            },
                        ],
                    }),
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: { content: 'answer' },
                            },
                        ],
                    }),
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: 'stop',
                                delta: {},
                            },
                        ],
                    }),
                ]),
                { compatibility: true }
            )
        );

        expect(events.map((event) => event.type)).toEqual([
            'reasoning-start',
            'reasoning-delta',
            'reasoning-end',
            'text-start',
            'text-delta',
            'text-end',
            'finish',
        ]);
    });

    it('should emit a compatible reasoning-only stream using the fallback field', async () => {
        const reasoningDelta = {
            content: null,
            reasoning: 'deep in thought',
        };
        const events = await collectEvents(
            transformStream(
                toAsyncIterable([
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: reasoningDelta,
                            },
                        ],
                    }),
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: 'length',
                                delta: {},
                            },
                        ],
                    }),
                ]),
                { compatibility: true }
            )
        );

        expect(events.map((event) => event.type)).toEqual([
            'reasoning-start',
            'reasoning-delta',
            'reasoning-end',
            'finish',
        ]);
        expect(events.at(-1)).toMatchObject({
            type: 'finish',
            finishReason: 'length',
        });
    });

    it('should keep text and compatible reasoning segments from overlapping', async () => {
        const reasoningDelta = {
            content: null,
            reasoning_content: 'reconsidering',
        };
        const events = await collectEvents(
            transformStream(
                toAsyncIterable([
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: { content: 'initial answer' },
                            },
                        ],
                    }),
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: null,
                                delta: reasoningDelta,
                            },
                        ],
                    }),
                    asChunk({
                        choices: [
                            {
                                index: 0,
                                finish_reason: 'stop',
                                delta: {},
                            },
                        ],
                    }),
                ]),
                { compatibility: true }
            )
        );

        expect(events.map((event) => event.type)).toEqual([
            'text-start',
            'text-delta',
            'text-end',
            'reasoning-start',
            'reasoning-delta',
            'reasoning-end',
            'finish',
        ]);
    });

    it('should not add reasoning_effort when reasoning is not configured', () => {
        const request = createGenerateRequest('gpt-5.1', {
            messages: [{ role: 'user', content: 'Hi' }],
        });

        expect(request).not.toHaveProperty('reasoning_effort');
    });
});

function asChatCompletion(value: Partial<ChatCompletion>): ChatCompletion {
    return {
        id: 'chatcmpl-1',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-5-mini',
        choices: [],
        ...value,
    };
}

function asChunk(value: Partial<ChatCompletionChunk>): ChatCompletionChunk {
    return {
        id: 'chunk-1',
        object: 'chat.completion.chunk',
        created: Date.now(),
        model: 'gpt-5-mini',
        choices: [],
        ...value,
    };
}

async function* toAsyncIterable<T>(values: T[]): AsyncIterable<T> {
    yield* values;
}

async function collectEvents<T>(stream: AsyncIterable<T>): Promise<T[]> {
    const events: T[] = [];
    for await (const event of stream) {
        events.push(event);
    }
    return events;
}

describe('system message placement', () => {
    it('should keep a later system message in place', () => {
        const request = createGenerateRequest('gpt-5-mini', {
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
