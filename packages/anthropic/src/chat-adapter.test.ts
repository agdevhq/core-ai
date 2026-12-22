import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
    ToolSchemaStrictnessError,
    UnsupportedSystemMessagePlacementError,
    ValidationError,
    defineTool,
    type GenerateOptions,
    type Message,
    type ToolSet,
    type UserMessage,
    TEXT_ONLY_MODALITIES,
} from '@core-ai/core-ai';
import type {
    Message as AnthropicMessage,
    RawMessageStreamEvent,
} from '@anthropic-ai/sdk/resources/messages/messages';
import {
    createStreamRequest,
    createStructuredOutputOptions,
    convertMessages,
    convertToolChoice,
    convertTools,
    getAnthropicRequestBetas,
    transformStream,
    validateCacheBreakpoints,
} from './chat-adapter.ts';
import {
    getAnthropicModelCapabilities,
    toAnthropicManualBudget,
} from './model-capabilities.ts';
import { toAsyncIterable } from '@core-ai/testing';

describe('convertMessages', () => {
    it('should send leading system messages as top-level system blocks', () => {
        const messages: Message[] = [
            { role: 'system', content: 'You are helpful.' },
            { role: 'user', content: 'Hello' },
        ];

        const result = convertMessages(messages);

        expect(result.system).toEqual([
            { type: 'text', text: 'You are helpful.' },
        ]);
        expect(result.messages).toEqual([{ role: 'user', content: 'Hello' }]);
        expect(result.cacheTtls).toEqual([]);
    });

    it('should emit one system block per leading message', () => {
        const messages: Message[] = [
            { role: 'system', content: 'Rule 1.' },
            { role: 'system', content: 'Rule 2.' },
            { role: 'user', content: 'Hi' },
        ];

        const result = convertMessages(messages);

        expect(result.system).toEqual([
            { type: 'text', text: 'Rule 1.' },
            { type: 'text', text: 'Rule 2.' },
        ]);
    });

    it('should omit system without system messages', () => {
        const result = convertMessages([{ role: 'user', content: 'Hi' }]);

        expect(result.system).toBeUndefined();
    });

    it('should drop system messages without non-whitespace text', () => {
        const messages: Message[] = [
            { role: 'system', content: '' },
            { role: 'system', content: 'Rule 1.' },
            { role: 'user', content: 'Hi' },
            { role: 'system', content: ' \n ' },
        ];

        const result = convertMessages(messages);

        expect(result.system).toEqual([{ type: 'text', text: 'Rule 1.' }]);
        expect(result.messages).toEqual([{ role: 'user', content: 'Hi' }]);
    });

    it('should omit system when every system message is empty', () => {
        const result = convertMessages([
            { role: 'system', content: '' },
            { role: 'user', content: 'Hi' },
        ]);

        expect(result.system).toBeUndefined();
    });

    it('should reject cache control on an empty system message', () => {
        expect(() =>
            convertMessages([
                {
                    role: 'system',
                    content: ' ',
                    providerOptions: {
                        anthropic: { cacheControl: { type: 'ephemeral' } },
                    },
                },
                { role: 'user', content: 'Hi' },
            ])
        ).toThrowError(ValidationError);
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

        const result = convertMessages(messages);

        expect(result.system).toEqual([
            { type: 'text', text: 'You are helpful.' },
        ]);
        expect(result.messages).toEqual([{ role: 'user', content: 'Hello' }]);
    });

    it('should attach cache control to a leading system block', () => {
        const messages: Message[] = [
            {
                role: 'system',
                content: 'Stable instructions.',
                providerOptions: {
                    anthropic: {
                        cacheControl: { type: 'ephemeral', ttl: '1h' },
                    },
                },
            },
            { role: 'system', content: 'More instructions.' },
            { role: 'user', content: 'Hi' },
        ];

        const result = convertMessages(messages);

        expect(result.system).toEqual([
            {
                type: 'text',
                text: 'Stable instructions.',
                cache_control: { type: 'ephemeral', ttl: '1h' },
            },
            { type: 'text', text: 'More instructions.' },
        ]);
        expect(result.cacheTtls).toEqual(['1h']);
    });

    it('should ignore system message options addressed to another provider', () => {
        const messages: Message[] = [
            {
                role: 'system',
                content: 'Stable instructions.',
                providerOptions: {
                    'anthropic-vertex': {
                        cacheControl: { type: 'ephemeral' },
                    },
                },
            },
            { role: 'user', content: 'Hi' },
        ];

        const result = convertMessages(messages, 'anthropic');

        expect(result.system).toEqual([
            { type: 'text', text: 'Stable instructions.' },
        ]);
        expect(result.cacheTtls).toEqual([]);
    });

    it('should keep later system messages in place', () => {
        const messages: Message[] = [
            { role: 'system', content: 'A' },
            { role: 'user', content: 'Hi' },
            { role: 'assistant', parts: [{ type: 'text', text: 'Hello!' }] },
            { role: 'user', content: 'Escalate' },
            { role: 'system', content: 'B' },
            { role: 'system', content: 'C' },
        ];

        const result = convertMessages(messages);

        expect(result.system).toEqual([{ type: 'text', text: 'A' }]);
        expect(result.messages).toEqual([
            { role: 'user', content: 'Hi' },
            { role: 'assistant', content: 'Hello!' },
            { role: 'user', content: 'Escalate' },
            { role: 'system', content: 'B' },
            { role: 'system', content: 'C' },
        ]);
    });

    it('should attach cache control to a later system message', () => {
        const messages: Message[] = [
            {
                role: 'system',
                content: 'A',
                providerOptions: {
                    anthropic: {
                        cacheControl: { type: 'ephemeral', ttl: '1h' },
                    },
                },
            },
            { role: 'user', content: 'Hi' },
            {
                role: 'system',
                content: 'B',
                providerOptions: {
                    anthropic: { cacheControl: { type: 'ephemeral' } },
                },
            },
        ];

        const result = convertMessages(messages);

        expect(result.messages.at(-1)).toEqual({
            role: 'system',
            content: [
                {
                    type: 'text',
                    text: 'B',
                    cache_control: { type: 'ephemeral' },
                },
            ],
        });
        expect(result.cacheTtls).toEqual(['1h', '5m']);
    });

    it('should attach cache control to a string user message', () => {
        const result = convertMessages([
            {
                role: 'user',
                content: 'Hi',
                providerOptions: {
                    anthropic: { cacheControl: { type: 'ephemeral' } },
                },
            },
        ]);

        expect(result.messages).toEqual([
            {
                role: 'user',
                content: [
                    {
                        type: 'text',
                        text: 'Hi',
                        cache_control: { type: 'ephemeral' },
                    },
                ],
            },
        ]);
        expect(result.cacheTtls).toEqual(['5m']);
    });

    it('should attach cache control to the last part of a user message', () => {
        const result = convertMessages([
            {
                role: 'user',
                content: [
                    { type: 'text', text: 'Describe this.' },
                    {
                        type: 'image',
                        source: { type: 'url', url: 'https://x.test/a.png' },
                    },
                ],
                providerOptions: {
                    anthropic: {
                        cacheControl: { type: 'ephemeral', ttl: '1h' },
                    },
                },
            },
        ]);

        expect(result.messages).toEqual([
            {
                role: 'user',
                content: [
                    { type: 'text', text: 'Describe this.' },
                    {
                        type: 'image',
                        source: { type: 'url', url: 'https://x.test/a.png' },
                        cache_control: { type: 'ephemeral', ttl: '1h' },
                    },
                ],
            },
        ]);
        expect(result.cacheTtls).toEqual(['1h']);
    });

    it('should reject cache control on a user message without a block to mark', () => {
        const contents: UserMessage['content'][] = [
            '',
            [],
            [
                { type: 'text', text: 'Describe this' },
                { type: 'text', text: '' },
            ],
        ];
        for (const content of contents) {
            expect(() =>
                convertMessages([
                    {
                        role: 'user',
                        content,
                        providerOptions: {
                            anthropic: { cacheControl: { type: 'ephemeral' } },
                        },
                    },
                ])
            ).toThrowError(
                'A user message with cacheControl must end with a non-empty content part; Anthropic cannot place a cache breakpoint on an empty text block.'
            );
        }
    });

    // Anthropic accepts a whitespace-only block with cache_control when the
    // message has other text, so it is passed through.
    it('should mark a whitespace-only last part', () => {
        const result = convertMessages([
            {
                role: 'user',
                content: [
                    { type: 'text', text: 'Describe this' },
                    { type: 'text', text: '  ' },
                ],
                providerOptions: {
                    anthropic: { cacheControl: { type: 'ephemeral' } },
                },
            },
        ]);

        expect(result.messages).toEqual([
            {
                role: 'user',
                content: [
                    { type: 'text', text: 'Describe this' },
                    {
                        type: 'text',
                        text: '  ',
                        cache_control: { type: 'ephemeral' },
                    },
                ],
            },
        ]);
    });

    it('should mark an image that ends a user message', () => {
        const result = convertMessages([
            {
                role: 'user',
                content: [
                    { type: 'text', text: 'Describe this' },
                    {
                        type: 'image',
                        source: {
                            type: 'url',
                            url: 'https://example.com/a.png',
                        },
                    },
                ],
                providerOptions: {
                    anthropic: {
                        cacheControl: { type: 'ephemeral', ttl: '1h' },
                    },
                },
            },
        ]);

        expect(result.messages[0]?.content).toEqual([
            { type: 'text', text: 'Describe this' },
            {
                type: 'image',
                source: { type: 'url', url: 'https://example.com/a.png' },
                cache_control: { type: 'ephemeral', ttl: '1h' },
            },
        ]);
        expect(result.cacheTtls).toEqual(['1h']);
    });

    // An untyped provider id lets this test pass options the typed
    // `anthropic` key would reject at compile time.
    it('should reject unknown user and tool result message options', () => {
        const providerOptions = { 'custom-anthropic': { topK: 5 } };
        expect(() =>
            convertMessages(
                [{ role: 'user', content: 'Hi', providerOptions }],
                'custom-anthropic'
            )
        ).toThrow();
        expect(() =>
            convertMessages(
                [
                    { role: 'user', content: 'Weather?' },
                    {
                        role: 'assistant',
                        parts: [
                            {
                                type: 'tool-call',
                                toolCall: {
                                    id: 'tc_1',
                                    name: 'weather',
                                    arguments: {},
                                },
                            },
                        ],
                    },
                    {
                        role: 'tool',
                        toolCallId: 'tc_1',
                        content: 'Sunny',
                        providerOptions,
                    },
                ],
                'custom-anthropic'
            )
        ).toThrow();
    });

    it('should mark a PDF document that ends a user message', () => {
        const result = convertMessages([
            {
                role: 'user',
                content: [
                    { type: 'text', text: 'Summarize' },
                    {
                        type: 'file',
                        mimeType: 'application/pdf',
                        data: 'JVBERi0=',
                    },
                ],
                providerOptions: {
                    anthropic: { cacheControl: { type: 'ephemeral' } },
                },
            },
        ]);

        expect(result.messages[0]?.content).toEqual([
            { type: 'text', text: 'Summarize' },
            expect.objectContaining({
                type: 'document',
                cache_control: { type: 'ephemeral' },
            }),
        ]);
        expect(result.cacheTtls).toEqual(['5m']);
    });

    it('should ignore user message options addressed to another provider', () => {
        const result = convertMessages(
            [
                {
                    role: 'user',
                    content: 'Hi',
                    providerOptions: {
                        'anthropic-vertex': {
                            cacheControl: { type: 'ephemeral' },
                        },
                    },
                },
            ],
            'anthropic'
        );

        expect(result.messages).toEqual([{ role: 'user', content: 'Hi' }]);
        expect(result.cacheTtls).toEqual([]);
    });

    it('should attach cache control to a tool result block', () => {
        const result = convertMessages([
            { role: 'user', content: 'Weather?' },
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'tool-call',
                        toolCall: {
                            id: 'tc_1',
                            name: 'weather',
                            arguments: {},
                        },
                    },
                ],
            },
            {
                role: 'tool',
                toolCallId: 'tc_1',
                content: 'Sunny',
                isError: false,
                providerOptions: {
                    anthropic: { cacheControl: { type: 'ephemeral' } },
                },
            },
        ]);

        expect(result.messages.at(-1)).toEqual({
            role: 'user',
            content: [
                {
                    type: 'tool_result',
                    tool_use_id: 'tc_1',
                    content: 'Sunny',
                    cache_control: { type: 'ephemeral' },
                },
            ],
        });
        expect(result.cacheTtls).toEqual(['5m']);
    });

    it('should keep tool result cache control on its own block when merging consecutive results', () => {
        const result = convertMessages([
            { role: 'user', content: 'Weather?' },
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'tool-call',
                        toolCall: {
                            id: 'tc_1',
                            name: 'weather',
                            arguments: {},
                        },
                    },
                    {
                        type: 'tool-call',
                        toolCall: {
                            id: 'tc_2',
                            name: 'weather',
                            arguments: {},
                        },
                    },
                    {
                        type: 'tool-call',
                        toolCall: {
                            id: 'tc_3',
                            name: 'weather',
                            arguments: {},
                        },
                    },
                ],
            },
            { role: 'tool', toolCallId: 'tc_1', content: 'Sunny' },
            {
                role: 'tool',
                toolCallId: 'tc_2',
                content: 'Rainy',
                providerOptions: {
                    anthropic: {
                        cacheControl: { type: 'ephemeral', ttl: '1h' },
                    },
                },
            },
            {
                role: 'tool',
                toolCallId: 'tc_3',
                content: 'Windy',
                providerOptions: {
                    anthropic: { cacheControl: { type: 'ephemeral' } },
                },
            },
        ]);

        expect(result.messages).toHaveLength(3);
        expect(result.messages.at(-1)).toEqual({
            role: 'user',
            content: [
                { type: 'tool_result', tool_use_id: 'tc_1', content: 'Sunny' },
                {
                    type: 'tool_result',
                    tool_use_id: 'tc_2',
                    content: 'Rainy',
                    cache_control: { type: 'ephemeral', ttl: '1h' },
                },
                {
                    type: 'tool_result',
                    tool_use_id: 'tc_3',
                    content: 'Windy',
                    cache_control: { type: 'ephemeral' },
                },
            ],
        });
        expect(result.cacheTtls).toEqual(['1h', '5m']);
    });

    it('should record breakpoints from every message role in message order', () => {
        const result = convertMessages([
            {
                role: 'system',
                content: 'Platform',
                providerOptions: {
                    anthropic: {
                        cacheControl: { type: 'ephemeral', ttl: '1h' },
                    },
                },
            },
            {
                role: 'user',
                content: 'Weather?',
                providerOptions: {
                    anthropic: {
                        cacheControl: { type: 'ephemeral', ttl: '1h' },
                    },
                },
            },
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'tool-call',
                        toolCall: {
                            id: 'tc_1',
                            name: 'weather',
                            arguments: {},
                        },
                    },
                ],
            },
            {
                role: 'tool',
                toolCallId: 'tc_1',
                content: 'Sunny',
                providerOptions: {
                    anthropic: { cacheControl: { type: 'ephemeral' } },
                },
            },
        ]);

        expect(result.cacheTtls).toEqual(['1h', '1h', '5m']);
    });

    it('should convert user image and pdf content', () => {
        const messages: Message[] = [
            {
                role: 'user',
                content: [
                    {
                        type: 'text',
                        text: 'Analyze these files',
                        metadata: { classification: 'public' },
                    },
                    {
                        type: 'image',
                        source: {
                            type: 'url',
                            url: 'https://example.com/photo.jpg',
                        },
                    },
                    {
                        type: 'file',
                        data: 'base64-pdf-data',
                        mimeType: 'application/pdf',
                    },
                ],
            },
        ];

        const result = convertMessages(messages);

        expect(result.messages).toEqual([
            {
                role: 'user',
                content: [
                    { type: 'text', text: 'Analyze these files' },
                    {
                        type: 'image',
                        source: {
                            type: 'url',
                            url: 'https://example.com/photo.jpg',
                        },
                    },
                    {
                        type: 'document',
                        source: {
                            type: 'base64',
                            media_type: 'application/pdf',
                            data: 'base64-pdf-data',
                        },
                    },
                ],
            },
        ]);
    });

    it('should convert assistant tool calls to tool_use blocks', () => {
        const messages: Message[] = [
            { role: 'user', content: 'weather?' },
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

        const result = convertMessages(messages);

        expect(result.messages[1]).toEqual({
            role: 'assistant',
            content: [
                {
                    type: 'tool_use',
                    id: 'tc_1',
                    name: 'search',
                    input: { query: 'weather' },
                },
            ],
        });
    });

    it('should convert tool results to user messages with tool_result blocks', () => {
        const messages: Message[] = [
            { role: 'user', content: 'weather?' },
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
            {
                role: 'tool',
                toolCallId: 'tc_1',
                content: 'Sunny',
                metadata: { validated: true },
            },
        ];

        const result = convertMessages(messages);

        expect(result.messages[2]).toEqual({
            role: 'user',
            content: [
                {
                    type: 'tool_result',
                    tool_use_id: 'tc_1',
                    content: 'Sunny',
                },
            ],
        });
    });

    it('should merge consecutive tool results into one user message', () => {
        const messages: Message[] = [
            { role: 'user', content: 'do both' },
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'tool-call',
                        toolCall: { id: 'tc_1', name: 'a', arguments: {} },
                    },
                    {
                        type: 'tool-call',
                        toolCall: { id: 'tc_2', name: 'b', arguments: {} },
                    },
                ],
            },
            { role: 'tool', toolCallId: 'tc_1', content: 'result1' },
            { role: 'tool', toolCallId: 'tc_2', content: 'result2' },
        ];

        const result = convertMessages(messages);

        expect(result.messages[2]).toEqual({
            role: 'user',
            content: [
                {
                    type: 'tool_result',
                    tool_use_id: 'tc_1',
                    content: 'result1',
                },
                {
                    type: 'tool_result',
                    tool_use_id: 'tc_2',
                    content: 'result2',
                },
            ],
        });
        expect(result.messages).toHaveLength(3);
    });
});

describe('convertTools', () => {
    it('should convert tools to Anthropic format', () => {
        const tools: ToolSet = {
            search: defineTool({
                name: 'search',
                description: 'Search the web',
                parameters: z.object({ query: z.string() }),
            }),
        };

        const result = convertTools(tools);

        expect(result[0]?.name).toBe('search');
        expect(result[0]?.description).toBe('Search the web');
        expect(result[0]?.strict).toBeUndefined();
        expect(result[0]?.input_schema).toMatchObject({
            type: 'object',
            properties: {
                query: { type: 'string' },
            },
        });
        expect(result[0]?.input_schema).not.toHaveProperty(
            'additionalProperties'
        );
    });

    it('should mark only explicitly strict tools as strict', () => {
        const tools: ToolSet = {
            internal: defineTool({
                name: 'internal',
                description: 'Internal tool',
                parameters: z.object({ id: z.string() }),
                strict: true,
            }),
            external: defineTool({
                name: 'external',
                description: 'External MCP tool',
                parameters: z.object({ query: z.string() }),
                strict: false,
            }),
            unset: defineTool({
                name: 'unset',
                description: 'No strict flag',
                parameters: z.object({ value: z.string() }),
            }),
        };

        const result = convertTools(tools);
        expect(result.find((tool) => tool.name === 'internal')?.strict).toBe(
            true
        );
        expect(
            result.find((tool) => tool.name === 'external')?.strict
        ).toBeUndefined();
        expect(
            result.find((tool) => tool.name === 'unset')?.strict
        ).toBeUndefined();
    });

    it('should rewrite discriminated unions from oneOf to anyOf', () => {
        const tools: ToolSet = {
            act: defineTool({
                name: 'act',
                description: 'Perform an action',
                parameters: z.object({
                    action: z.discriminatedUnion('kind', [
                        z.object({ kind: z.literal('open'), path: z.string() }),
                        z.object({ kind: z.literal('close') }),
                    ]),
                }),
                strict: true,
            }),
        };

        const action = (
            convertTools(tools)[0]?.input_schema as {
                properties: { action: Record<string, unknown> };
            }
        ).properties.action;

        expect(action).not.toHaveProperty('oneOf');
        expect(action['anyOf']).toHaveLength(2);
        for (const branch of action['anyOf'] as Array<
            Record<string, unknown>
        >) {
            expect(branch).toMatchObject({ additionalProperties: false });
        }
    });

    it('should require nullable and defaulted keys of strict tools', () => {
        const tools: ToolSet = {
            search: defineTool({
                name: 'search',
                description: 'Search',
                parameters: z.object({
                    query: z.string(),
                    label: z.string().nullable().optional(),
                    mode: z.enum(['fast', 'safe']).default('safe'),
                }),
                strict: true,
            }),
        };

        expect(convertTools(tools)[0]?.input_schema).toMatchObject({
            required: ['query', 'label', 'mode'],
        });
    });

    it('should normalize strict tool schemas and leave non-strict ones raw', () => {
        const parameters = z.object({
            value: z.string().min(3),
            count: z.int().max(10),
        });
        const tools: ToolSet = {
            strict: defineTool({
                name: 'strict',
                description: 'Strict tool',
                parameters,
                strict: true,
            }),
            nonStrict: defineTool({
                name: 'non-strict',
                description: 'Non-strict tool',
                parameters,
                strict: false,
            }),
        };

        const result = convertTools(tools);
        const strictSchema = result.find(
            (tool) => tool.name === 'strict'
        )?.input_schema;
        const nonStrictSchema = result.find(
            (tool) => tool.name === 'non-strict'
        )?.input_schema;

        expect(strictSchema).not.toHaveProperty('$schema');
        expect(strictSchema).toHaveProperty('additionalProperties', false);
        expect(strictSchema).not.toHaveProperty('properties.value.minLength');
        expect(strictSchema).not.toHaveProperty('properties.count.maximum');

        expect(nonStrictSchema).toHaveProperty('$schema');
        expect(nonStrictSchema).not.toHaveProperty('additionalProperties');
        expect(nonStrictSchema).toHaveProperty('properties.value.minLength', 3);
        expect(nonStrictSchema).toHaveProperty('properties.count.maximum', 10);
    });
});

describe('strict tool validation', () => {
    const messages = [{ role: 'user' as const, content: 'Use a tool' }];

    it('should never mark tools strict without a per-tool opt-in', () => {
        const tools = createTools(1);

        const request = createStreamRequest('claude-sonnet-4-6', 4096, {
            messages,
            tools,
        });

        expect(request.tools?.[0]).not.toHaveProperty('strict');
    });

    it('should reject explicit strictness for known-unsupported models', () => {
        const tools = createTools(1, true);

        for (const modelId of ['claude-sonnet-4', 'claude-3-5-sonnet']) {
            expect(() =>
                createStreamRequest(modelId, 4096, { messages, tools })
            ).toThrowError(ToolSchemaStrictnessError);
        }
    });

    it('should forward explicit strictness for unknown and future models', () => {
        const tools = createTools(1, true);

        const request = createStreamRequest('claude-future-6', 4096, {
            messages,
            tools,
        });

        expect(request.tools?.[0]).toHaveProperty('strict', true);
    });

    it('should allow 20 strict tools and reject 21', () => {
        expect(() =>
            createStreamRequest('claude-sonnet-4-6', 4096, {
                messages,
                tools: createTools(20, true),
            })
        ).not.toThrow();

        expect(() =>
            createStreamRequest('claude-sonnet-4-6', 4096, {
                messages,
                tools: createTools(21, true),
            })
        ).toThrowError(/supports at most 20 strict tools/);
    });

    it('should allow 16 union-typed parameters across strict tools and reject 17', () => {
        const nullableTool = (name: string, count: number) => ({
            name,
            description: name,
            strict: true,
            parameters: {
                type: 'object',
                properties: Object.fromEntries(
                    Array.from({ length: count }, (_, index) => [
                        `f${index}`,
                        { type: ['string', 'null'] },
                    ])
                ),
                required: Array.from({ length: count }, (_, i) => `f${i}`),
                additionalProperties: false,
            },
        });

        expect(() =>
            createStreamRequest('claude-sonnet-4-6', 4096, {
                messages,
                tools: { a: nullableTool('a', 8), b: nullableTool('b', 8) },
            })
        ).not.toThrow();

        expect(() =>
            createStreamRequest('claude-sonnet-4-6', 4096, {
                messages,
                tools: { a: nullableTool('a', 8), b: nullableTool('b', 9) },
            })
        ).toThrowError(/supports at most 16 union-typed parameters/);
    });

    it('should not count plain tools toward the strict tool limit', () => {
        expect(() =>
            createStreamRequest('claude-sonnet-4-6', 4096, {
                messages,
                tools: createTools(25),
            })
        ).not.toThrow();
    });
});

describe('convertToolChoice', () => {
    it('should convert auto and none', () => {
        expect(convertToolChoice('auto')).toEqual({ type: 'auto' });
        expect(convertToolChoice('none')).toEqual({ type: 'none' });
    });

    it('should convert required to any', () => {
        expect(convertToolChoice('required')).toEqual({ type: 'any' });
    });

    it('should convert specific tool choice', () => {
        expect(
            convertToolChoice({
                type: 'tool',
                toolName: 'search',
            })
        ).toEqual({
            type: 'tool',
            name: 'search',
        });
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
                        url: 'https://example.com/photo.jpg',
                    },
                },
            ],
        },
    ];

    it('should honor capabilities supplied by a wrapping provider', () => {
        const textOnly = {
            ...getAnthropicModelCapabilities('claude-sonnet-4-6'),
            modalities: TEXT_ONLY_MODALITIES,
        };

        expect(() =>
            createStreamRequest(
                'claude-sonnet-4-6',
                4096,
                { messages },
                'anthropic',
                { capabilities: textOnly }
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
            createStreamRequest(
                'claude-sonnet-4-6',
                4096,
                { messages: audioMessages },
                'anthropic'
            )
        ).toThrowError(/input modality: audio/);
    });
});

describe('structured output helpers', () => {
    it('should create output_config-based options for structured output', () => {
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

        expect(result.toolChoice).toBeUndefined();
        expect(result.tools).toBeUndefined();
        expect(result.providerOptions).toMatchObject({
            anthropic: {
                outputConfig: {
                    format: {
                        type: 'json_schema',
                        schema: {
                            type: 'object',
                            additionalProperties: false,
                        },
                    },
                },
            },
        });
    });

    it('should drop unsupported keywords only where they are schema keywords', () => {
        const result = createStructuredOutputOptions({
            messages: [{ role: 'user', content: 'Return a range' }],
            schema: z.object({
                minimum: z.number().min(0),
                maxLength: z.int(),
            }),
        });

        expect(result.providerOptions).toMatchObject({
            anthropic: {
                outputConfig: {
                    format: {
                        schema: {
                            properties: {
                                minimum: { type: 'number' },
                                maxLength: { type: 'integer' },
                            },
                            required: ['minimum', 'maxLength'],
                        },
                    },
                },
            },
        });
    });

    it('should send record value schemas as declared', () => {
        // Anthropic rejects them with a 400 ("additionalProperties: object"
        // is not supported); closing them instead would silently limit the
        // model to an empty record.
        const result = createStructuredOutputOptions({
            messages: [{ role: 'user', content: 'Return tags' }],
            schema: z.object({ tags: z.record(z.string(), z.string()) }),
        });

        expect(result.providerOptions).toMatchObject({
            anthropic: {
                outputConfig: {
                    format: {
                        schema: {
                            properties: {
                                tags: {
                                    additionalProperties: { type: 'string' },
                                },
                            },
                        },
                    },
                },
            },
        });
    });
});

describe('reasoning support', () => {
    it('should reconstruct thinking and redacted thinking parts in assistant messages', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'reasoning',
                        text: 'thought',
                        metadata: { internal: true },
                        providerMetadata: {
                            anthropic: { signature: 'sig_123' },
                        },
                    },
                    {
                        type: 'reasoning',
                        text: '',
                        providerMetadata: {
                            anthropic: { signature: 'sig_omitted' },
                        },
                    },
                    {
                        type: 'reasoning',
                        text: '',
                        providerMetadata: {
                            anthropic: { redactedData: 'redacted_payload' },
                        },
                    },
                    {
                        type: 'text',
                        text: 'answer',
                    },
                ],
            },
        ];

        const result = convertMessages(messages);
        expect(result.messages).toEqual([
            {
                role: 'assistant',
                content: [
                    {
                        type: 'thinking',
                        thinking: 'thought',
                        signature: 'sig_123',
                    },
                    {
                        type: 'thinking',
                        thinking: '',
                        signature: 'sig_omitted',
                    },
                    {
                        type: 'redacted_thinking',
                        data: 'redacted_payload',
                    },
                    {
                        type: 'text',
                        text: 'answer',
                    },
                ],
            },
        ]);
    });

    it('should wrap cross-provider reasoning in <thinking> tags', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'reasoning',
                        text: 'step-by-step thought',
                        providerMetadata: {
                            openai: { encryptedContent: 'enc_123' },
                        },
                    },
                    { type: 'text', text: 'answer' },
                ],
            },
        ];

        const result = convertMessages(messages);
        expect(result.messages).toEqual([
            {
                role: 'assistant',
                content: [
                    {
                        type: 'text',
                        text: '<thinking>step-by-step thought</thinking>',
                    },
                    { type: 'text', text: 'answer' },
                ],
            },
        ]);
    });

    it('should map adaptive and manual reasoning fields', () => {
        const adaptiveOptions = {
            messages: [{ role: 'user', content: 'Hi' }],
            tools: {
                tool: defineTool({
                    name: 'tool',
                    description: 'Test tool',
                    parameters: z.object({ query: z.string() }),
                }),
            },
            reasoning: { effort: 'max' },
        } satisfies GenerateOptions;
        const adaptive = createStreamRequest(
            'claude-opus-4-6',
            4096,
            adaptiveOptions
        );

        expect(adaptive).toMatchObject({
            thinking: { type: 'adaptive', display: 'summarized' },
            output_config: { effort: 'max' },
        });
        expect(
            getAnthropicRequestBetas('claude-opus-4-6', adaptiveOptions)
        ).toEqual([]);

        const manualOptions = {
            messages: [{ role: 'user', content: 'Hi' }],
            tools: adaptiveOptions.tools,
            reasoning: { effort: 'medium' },
        } satisfies GenerateOptions;
        const manual = createStreamRequest(
            'claude-sonnet-4-5',
            undefined,
            manualOptions
        );
        expect(manual).toMatchObject({
            max_tokens: 64_000,
            thinking: {
                type: 'enabled',
                budget_tokens: 8192,
                display: 'summarized',
            },
        });
        expect(manual).not.toHaveProperty('betas');
        expect(
            getAnthropicRequestBetas('claude-sonnet-4-5', manualOptions)
        ).toEqual(['interleaved-thinking-2025-05-14']);

        const clamped = createStreamRequest('claude-future-5', 4096, {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'max' },
        });
        expect(clamped).toHaveProperty('output_config.effort', 'high');

        for (const modelId of [
            'claude-opus-5-6',
            'claude-sonnet-5-6',
            'claude-opus-5-5',
            'claude-sonnet-5-5',
            'claude-fable-5-2',
            'claude-mythos-5-2',
            'claude-fable-5-1',
            'claude-mythos-5-1',
            'claude-haiku-5-5',
        ]) {
            expect(
                createStreamRequest(modelId, 4096, {
                    messages: [{ role: 'user', content: 'Hi' }],
                    reasoning: { effort: 'max' },
                })
            ).toMatchObject({
                thinking: { type: 'adaptive', display: 'summarized' },
                output_config: { effort: 'max' },
            });
        }
    });

    it.each([
        'claude-opus-5-6',
        'claude-sonnet-5-6',
        'claude-opus-5-5',
        'claude-sonnet-5-5',
        'claude-fable-5-2',
        'claude-mythos-5-2',
        'claude-fable-5-1',
        'claude-mythos-5-1',
    ])(
        'should reject forced tool choice on every request for %s',
        (modelId) => {
            expect(() =>
                createStreamRequest(modelId, 4096, {
                    messages: [{ role: 'user', content: 'Hi' }],
                    toolChoice: 'required',
                })
            ).toThrowError(
                new RegExp(
                    `^Anthropic model "${modelId}" does not support toolChoice "required"$`
                )
            );

            expect(() =>
                createStreamRequest(modelId, 4096, {
                    messages: [{ role: 'user', content: 'Hi' }],
                    toolChoice: { type: 'tool', toolName: 'search' },
                })
            ).toThrowError(
                new RegExp(
                    `^Anthropic model "${modelId}" does not support toolChoice "tool"$`
                )
            );

            expect(() =>
                createStreamRequest(modelId, 4096, {
                    messages: [{ role: 'user', content: 'Hi' }],
                    reasoning: { effort: 'high' },
                    toolChoice: 'required',
                })
            ).toThrowError(
                new RegExp(
                    `^Anthropic model "${modelId}" does not support toolChoice "required"$`
                )
            );

            expect(() =>
                createStreamRequest(modelId, 4096, {
                    messages: [{ role: 'user', content: 'Hi' }],
                    toolChoice: 'auto',
                })
            ).not.toThrow();

            expect(() =>
                createStreamRequest(modelId, 4096, {
                    messages: [{ role: 'user', content: 'Hi' }],
                    toolChoice: 'none',
                })
            ).not.toThrow();
        }
    );

    it.each([
        'claude-opus-5',
        'claude-sonnet-5',
        'claude-fable-5',
        'claude-mythos-5',
        'claude-haiku-5-5',
    ])(
        'should allow forced tool choice when reasoning is omitted for %s',
        (modelId) => {
            expect(() =>
                createStreamRequest(modelId, 4096, {
                    messages: [{ role: 'user', content: 'Hi' }],
                    toolChoice: 'required',
                })
            ).not.toThrow();
        }
    );

    it('should include cache_control when cacheControl provider option is set', () => {
        const request = createStreamRequest('claude-sonnet-4-6', 4096, {
            messages: [{ role: 'user', content: 'Hello' }],
            providerOptions: {
                anthropic: {
                    cacheControl: { type: 'ephemeral' },
                },
            },
        });

        expect(request).toHaveProperty('cache_control', { type: 'ephemeral' });
    });

    it('should pass ttl in cache_control when specified', () => {
        const request = createStreamRequest('claude-sonnet-4-6', 4096, {
            messages: [{ role: 'user', content: 'Hello' }],
            providerOptions: {
                anthropic: {
                    cacheControl: { type: 'ephemeral', ttl: '1h' },
                },
            },
        });

        expect(request).toHaveProperty('cache_control', {
            type: 'ephemeral',
            ttl: '1h',
        });
    });

    it('should keep provider betas out of the request body', () => {
        const options = {
            messages: [{ role: 'user' as const, content: 'Hello' }],
            providerOptions: {
                anthropic: {
                    betas: ['custom-beta'],
                },
            },
        };
        const request = createStreamRequest('claude-sonnet-5', 4096, options);

        expect(request).not.toHaveProperty('betas');
        expect(getAnthropicRequestBetas('claude-sonnet-5', options)).toEqual([
            'custom-beta',
        ]);
    });

    describe.each([
        { providerId: 'anthropic', foreignKey: 'anthropic-vertex' },
        { providerId: 'anthropic-vertex', foreignKey: 'anthropic' },
    ])(
        'provider options for provider id $providerId',
        ({ providerId, foreignKey }) => {
            const messages = [{ role: 'user' as const, content: 'Hello' }];
            const providerFields = {
                topK: 5,
                betas: ['custom-beta'],
                cacheControl: { type: 'ephemeral' as const },
            };

            it('should read options under its own key', () => {
                const options = {
                    messages,
                    providerOptions: { [providerId]: providerFields },
                };

                expect(
                    createStreamRequest(
                        'claude-sonnet-4-5',
                        4096,
                        options,
                        providerId
                    )
                ).toMatchObject({
                    top_k: 5,
                    cache_control: { type: 'ephemeral' },
                });
                expect(
                    getAnthropicRequestBetas(
                        'claude-sonnet-4-5',
                        options,
                        providerId
                    )
                ).toEqual(['custom-beta']);
            });

            it('should ignore options under a foreign key', () => {
                const options = {
                    messages,
                    providerOptions: {
                        [foreignKey]: { ...providerFields, unknown: true },
                    },
                };

                const request = createStreamRequest(
                    'claude-sonnet-4-5',
                    4096,
                    options,
                    providerId
                );

                expect(request).not.toHaveProperty('top_k');
                expect(request).not.toHaveProperty('cache_control');
                expect(
                    getAnthropicRequestBetas(
                        'claude-sonnet-4-5',
                        options,
                        providerId
                    )
                ).toEqual([]);
            });

            it('should place structured output config under its own key', () => {
                const result = createStructuredOutputOptions(
                    {
                        messages,
                        schema: z.object({ city: z.string() }),
                        providerOptions: {
                            [providerId]: { topK: 5 },
                            [foreignKey]: { topK: 7 },
                        },
                    },
                    providerId
                );

                expect(result.providerOptions?.[providerId]).toMatchObject({
                    topK: 5,
                    outputConfig: { format: { type: 'json_schema' } },
                });
                expect(result.providerOptions?.[foreignKey]).toEqual({
                    topK: 7,
                });
                expect(
                    createStreamRequest(
                        'claude-sonnet-4-5',
                        4096,
                        result,
                        providerId
                    )
                ).toMatchObject({
                    top_k: 5,
                    output_config: { format: { type: 'json_schema' } },
                });
            });
        }
    );

    it('should validate incompatible config when reasoning is enabled', () => {
        expect(() =>
            createStreamRequest('claude-sonnet-4', undefined, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'high' },
                temperature: 0.2,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-sonnet-4', undefined, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'high' },
                topP: 0.9,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-sonnet-4', undefined, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'high' },
                toolChoice: { type: 'tool', toolName: 'search' },
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-sonnet-4', undefined, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'high' },
                toolChoice: 'required',
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-sonnet-4', undefined, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'high' },
                topP: 0.95,
            })
        ).not.toThrow();

        expect(() =>
            createStreamRequest('claude-sonnet-4', undefined, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'high' },
                toolChoice: 'auto',
                topP: 0.96,
            })
        ).not.toThrow();

        expect(() =>
            createStreamRequest('claude-sonnet-4', undefined, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'high' },
                toolChoice: 'none',
            })
        ).not.toThrow();

        expect(() =>
            createStreamRequest('claude-sonnet-4', undefined, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'high' },
                providerOptions: { anthropic: { topK: 5 } },
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-sonnet-4-5', 1024, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'minimal' },
            })
        ).toThrowError(ValidationError);
    });

    it('should send the manual thinking budget unchanged when maxTokens holds it', () => {
        const request = createStreamRequest('claude-sonnet-4-5', undefined, {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'high' },
            maxTokens: 40_000,
        });

        expect(request).toMatchObject({
            max_tokens: 40_000,
            thinking: { type: 'enabled', budget_tokens: 32_000 },
        });
    });

    it.each(
        [
            'claude-opus-4-5',
            'claude-sonnet-4-5',
            'claude-haiku-4-5',
            'claude-sonnet-4',
            'claude-sonnet-3-7',
            'claude-opus-4-1',
            'claude-opus-4',
        ].flatMap((modelId) =>
            (['minimal', 'low', 'medium', 'high', 'max'] as const).map(
                (effort) => [modelId, effort] as const
            )
        )
    )(
        'should fit the %s %s thinking budget into the omitted limit',
        (modelId, effort) => {
            const request = createStreamRequest(modelId, undefined, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort },
            });

            const ceiling =
                getAnthropicModelCapabilities(modelId).output?.maxTokens ?? 0;
            const budget = toAnthropicManualBudget(effort, ceiling);

            expect(request).toMatchObject({
                max_tokens: ceiling,
                thinking: { type: 'enabled', budget_tokens: budget },
            });
            expect(budget).toBeLessThan(ceiling);
        }
    );

    it.each([
        ['maxTokens', { maxTokens: 32_000 }, undefined],
        ['defaultMaxTokens', {}, 32_000],
    ])(
        'should reject a %s that cannot hold the manual thinking budget',
        (_label, limit, defaultMaxTokens) => {
            expect(() =>
                createStreamRequest('claude-sonnet-4-5', defaultMaxTokens, {
                    messages: [{ role: 'user', content: 'Hi' }],
                    reasoning: { effort: 'high' },
                    ...limit,
                })
            ).toThrowError(
                /needs maxTokens above the 32000-token thinking budget of reasoning effort "high", but maxTokens is 32000/
            );
        }
    );

    it('should not reject small limits for adaptive thinking', () => {
        const request = createStreamRequest('claude-opus-4-6', undefined, {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'max' },
            maxTokens: 1000,
        });

        expect(request).toMatchObject({
            max_tokens: 1000,
            output_config: { effort: 'max' },
        });
    });

    it('should attribute validation errors to a custom provider id', () => {
        expect.assertions(2);

        try {
            createStreamRequest(
                'claude-sonnet-4',
                4096,
                {
                    messages: [{ role: 'user', content: 'Hi' }],
                    reasoning: { effort: 'high' },
                    temperature: 0.2,
                },
                'anthropic-vertex'
            );
        } catch (error) {
            expect(error).toBeInstanceOf(ValidationError);
            expect((error as ValidationError).provider).toBe(
                'anthropic-vertex'
            );
        }
    });

    it('should reject non-default sampling for newer models without explicit reasoning', () => {
        expect(() =>
            createStreamRequest('claude-opus-5-6', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                temperature: 0.5,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-sonnet-5-6', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                temperature: 0.5,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-opus-5-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                temperature: 0.5,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-sonnet-5-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                temperature: 0.5,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-fable-5-2', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                temperature: 0.5,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-mythos-5-2', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                topP: 0.96,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-fable-5-1', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                temperature: 0.5,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-mythos-5-1', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                topP: 0.96,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-sonnet-5-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                topP: 0.96,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-sonnet-5-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                providerOptions: { anthropic: { topK: 5 } },
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-sonnet-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                temperature: 0.5,
            })
        ).toThrowError(ValidationError);

        expect(() =>
            createStreamRequest('claude-sonnet-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                temperature: 1,
                topP: 1,
            })
        ).not.toThrow();
    });

    it('should apply Claude Haiku 5.5 sampling and tool-choice rules', () => {
        expect(() =>
            createStreamRequest('claude-haiku-5-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                temperature: 0.5,
            })
        ).toThrowError(/only supports the default temperature of 1/);

        expect(() =>
            createStreamRequest('claude-haiku-5-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                topP: 1,
            })
        ).toThrowError(/only supports the default topP of 0\.99/);

        expect(() =>
            createStreamRequest('claude-haiku-5-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                temperature: 1,
                topP: 0.99,
            })
        ).toThrowError(
            /does not support setting temperature and topP together/
        );

        expect(() =>
            createStreamRequest('claude-haiku-5-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                topP: 0.99,
            })
        ).not.toThrow();

        expect(() =>
            createStreamRequest('claude-haiku-5-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                temperature: 1,
            })
        ).not.toThrow();

        expect(() =>
            createStreamRequest('claude-haiku-5-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'high' },
                topP: 0.99,
            })
        ).not.toThrow();

        expect(() =>
            createStreamRequest('claude-haiku-5-5', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'max' },
                toolChoice: 'required',
            })
        ).toThrowError(
            /does not support toolChoice "required" when reasoning is enabled/
        );
    });

    it('should reject invalid anthropic provider options', () => {
        const invalidProviderOptions = {
            anthropic: { topK: '5' },
        } as unknown as GenerateOptions['providerOptions'];

        expect(() =>
            createStreamRequest('claude-sonnet-4', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                providerOptions: invalidProviderOptions,
            })
        ).toThrowError(/expected number/);
    });

    it('should reject null anthropic provider options', () => {
        const invalidProviderOptions = {
            anthropic: null,
        } as unknown as GenerateOptions['providerOptions'];

        expect(() =>
            createStreamRequest('claude-sonnet-4', 4096, {
                messages: [{ role: 'user', content: 'Hi' }],
                providerOptions: invalidProviderOptions,
            })
        ).toThrowError(/expected object, received null/);
    });

    it('should emit redacted thinking blocks as reasoning with their data', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<RawMessageStreamEvent>([
                {
                    type: 'content_block_start',
                    index: 0,
                    content_block: {
                        type: 'redacted_thinking',
                        data: 'hidden_data',
                    },
                },
                { type: 'content_block_stop', index: 0 },
            ])
        )) {
            events.push(event);
        }

        expect(events.slice(0, 2)).toEqual([
            { type: 'reasoning-start' },
            {
                type: 'reasoning-end',
                providerMetadata: {
                    anthropic: { redactedData: 'hidden_data' },
                },
            },
        ]);
    });

    it('should emit reasoning events from thinking deltas in streams', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<RawMessageStreamEvent>([
                {
                    type: 'message_start',
                    message: asAnthropicMessage({
                        content: [],
                        stop_reason: null,
                        usage: { input_tokens: 10, output_tokens: 0 },
                    }),
                },
                {
                    type: 'content_block_start',
                    index: 0,
                    content_block: {
                        type: 'thinking',
                        thinking: '',
                    } as never,
                },
                {
                    type: 'content_block_delta',
                    index: 0,
                    delta: {
                        type: 'thinking_delta',
                        thinking: 'reason ',
                    } as never,
                },
                {
                    type: 'content_block_delta',
                    index: 0,
                    delta: {
                        type: 'signature_delta',
                        signature: 'sig_1',
                    } as never,
                },
                {
                    type: 'content_block_stop',
                    index: 0,
                },
                {
                    type: 'message_delta',
                    delta: {
                        stop_reason: 'end_turn',
                        stop_sequence: null,
                        container: null,
                        stop_details: null,
                    },
                    usage: {
                        input_tokens: 10,
                        output_tokens: 2,
                        cache_creation_input_tokens: null,
                        cache_read_input_tokens: null,
                        output_tokens_details: null,
                        server_tool_use: null,
                    },
                },
                {
                    type: 'message_stop',
                },
            ])
        )) {
            events.push(event);
        }

        expect(events.map((event) => event.type)).toContain('reasoning-start');
        expect(events.map((event) => event.type)).toContain('reasoning-delta');
        expect(events.map((event) => event.type)).toContain('reasoning-end');
        expect(events.find((event) => event.type === 'reasoning-end')).toEqual({
            type: 'reasoning-end',
            providerMetadata: {
                anthropic: { signature: 'sig_1' },
            },
        });
    });

    it('should emit reasoning-end before tool-call events in stream', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<RawMessageStreamEvent>([
                {
                    type: 'message_start',
                    message: asAnthropicMessage({
                        content: [],
                        stop_reason: null,
                        usage: { input_tokens: 10, output_tokens: 0 },
                    }),
                },
                {
                    type: 'content_block_start',
                    index: 0,
                    content_block: {
                        type: 'thinking',
                        thinking: '',
                    } as never,
                },
                {
                    type: 'content_block_delta',
                    index: 0,
                    delta: {
                        type: 'thinking_delta',
                        thinking: 'reasoning',
                    } as never,
                },
                {
                    type: 'content_block_stop',
                    index: 0,
                },
                {
                    type: 'content_block_start',
                    index: 1,
                    content_block: {
                        type: 'tool_use',
                        id: 'tu_1',
                        name: 'search',
                        input: {},
                    } as never,
                },
                {
                    type: 'content_block_delta',
                    index: 1,
                    delta: {
                        type: 'input_json_delta',
                        partial_json: '{"q":"test"}',
                    } as never,
                },
                {
                    type: 'content_block_stop',
                    index: 1,
                },
                {
                    type: 'message_delta',
                    delta: {
                        stop_reason: 'tool_use',
                        stop_sequence: null,
                        container: null,
                        stop_details: null,
                    },
                    usage: {
                        input_tokens: 10,
                        output_tokens: 4,
                        cache_creation_input_tokens: null,
                        cache_read_input_tokens: null,
                        output_tokens_details: null,
                        server_tool_use: null,
                    },
                },
                { type: 'message_stop' },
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
            toAsyncIterable<RawMessageStreamEvent>([
                {
                    type: 'message_start',
                    message: asAnthropicMessage({
                        content: [],
                        stop_reason: null,
                        usage: { input_tokens: 10, output_tokens: 0 },
                    }),
                },
                {
                    type: 'content_block_start',
                    index: 0,
                    content_block: {
                        type: 'thinking',
                        thinking: '',
                    } as never,
                },
                {
                    type: 'content_block_delta',
                    index: 0,
                    delta: {
                        type: 'thinking_delta',
                        thinking: 'only reasoning',
                    } as never,
                },
                {
                    type: 'content_block_stop',
                    index: 0,
                },
                {
                    type: 'message_delta',
                    delta: {
                        stop_reason: 'end_turn',
                        stop_sequence: null,
                        container: null,
                        stop_details: null,
                    },
                    usage: {
                        input_tokens: 10,
                        output_tokens: 1,
                        cache_creation_input_tokens: null,
                        cache_read_input_tokens: null,
                        output_tokens_details: null,
                        server_tool_use: null,
                    },
                },
                { type: 'message_stop' },
            ])
        )) {
            events.push(event);
        }

        const types = events.map((e) => e.type);
        expect(types).toEqual([
            'reasoning-start',
            'reasoning-delta',
            'reasoning-end',
            'finish',
        ]);
    });

    it('should preserve reasoning token usage when message_delta omits output_tokens_details', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<RawMessageStreamEvent>([
                {
                    type: 'message_start',
                    message: asAnthropicMessage({
                        content: [],
                        stop_reason: null,
                        usage: {
                            input_tokens: 10,
                            output_tokens: 0,
                            output_tokens_details: { thinking_tokens: 3 },
                        },
                    }),
                },
                {
                    type: 'message_delta',
                    delta: {
                        stop_reason: 'end_turn',
                        stop_sequence: null,
                        container: null,
                        stop_details: null,
                    },
                    usage: {
                        input_tokens: 10,
                        output_tokens: 2,
                        cache_creation_input_tokens: null,
                        cache_read_input_tokens: null,
                        output_tokens_details: null,
                        server_tool_use: null,
                    },
                },
                { type: 'message_stop' },
            ])
        )) {
            events.push(event);
        }

        const finish = events.find((event) => event.type === 'finish');
        expect(finish?.usage.outputTokenDetails.reasoningTokens).toBe(3);
    });

    it('should map model_context_window_exceeded to a length finish', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<RawMessageStreamEvent>([
                {
                    type: 'message_start',
                    message: asAnthropicMessage({
                        content: [],
                        stop_reason: null,
                        usage: { input_tokens: 10, output_tokens: 0 },
                    }),
                },
                {
                    type: 'message_delta',
                    delta: {
                        stop_reason: 'model_context_window_exceeded',
                        stop_sequence: null,
                        container: null,
                        stop_details: null,
                    },
                    usage: {
                        input_tokens: 10,
                        output_tokens: 2,
                        cache_creation_input_tokens: null,
                        cache_read_input_tokens: null,
                        output_tokens_details: null,
                        server_tool_use: null,
                    },
                },
                { type: 'message_stop' },
            ])
        )) {
            events.push(event);
        }

        const finish = events.find((event) => event.type === 'finish');
        expect(finish?.finishReason).toBe('length');
    });

    it.each(['end_turn', 'stop_sequence'] as const)(
        'should finish with tool-calls when tool calls end with %s',
        async (stopReason) => {
            const events = [];
            for await (const event of transformStream(
                toolCallStream(stopReason)
            )) {
                events.push(event);
            }

            const finish = events.find((event) => event.type === 'finish');
            expect(finish?.finishReason).toBe('tool-calls');
        }
    );

    it('should keep a length finish when a tool call is truncated', async () => {
        const events = [];
        for await (const event of transformStream(
            toolCallStream('max_tokens')
        )) {
            events.push(event);
        }

        const finish = events.find((event) => event.type === 'finish');
        expect(finish?.finishReason).toBe('length');
    });
});

function toolCallStream(
    stopReason: NonNullable<AnthropicMessage['stop_reason']>
): AsyncIterable<RawMessageStreamEvent> {
    return toAsyncIterable<RawMessageStreamEvent>([
        {
            type: 'message_start',
            message: asAnthropicMessage({
                content: [],
                stop_reason: null,
                usage: { input_tokens: 10, output_tokens: 0 },
            }),
        },
        {
            type: 'content_block_start',
            index: 0,
            content_block: {
                type: 'tool_use',
                id: 'toolu_1',
                name: 'search',
                input: {},
            } as never,
        },
        {
            type: 'content_block_delta',
            index: 0,
            delta: {
                type: 'input_json_delta',
                partial_json: '{"query":"weather"}',
            },
        },
        {
            type: 'content_block_stop',
            index: 0,
        },
        {
            type: 'message_delta',
            delta: {
                stop_reason: stopReason,
                stop_sequence: null,
                container: null,
                stop_details: null,
            },
            usage: {
                input_tokens: 10,
                output_tokens: 5,
                cache_creation_input_tokens: null,
                cache_read_input_tokens: null,
                output_tokens_details: null,
                server_tool_use: null,
            },
        },
        { type: 'message_stop' },
    ]);
}

function createTools(count: number, strict?: boolean): ToolSet {
    return Object.fromEntries(
        Array.from({ length: count }, (_, index) => {
            const name = `tool-${index}`;
            return [
                name,
                defineTool({
                    name,
                    description: `Tool ${index}`,
                    parameters: z.object({ value: z.string() }),
                    ...(strict === undefined ? {} : { strict }),
                }),
            ];
        })
    );
}

function asAnthropicMessage(value: {
    content: unknown[];
    stop_reason: AnthropicMessage['stop_reason'];
    usage: {
        input_tokens: number;
        output_tokens: number;
        cache_read_input_tokens?: number | null;
        cache_creation_input_tokens?: number | null;
        output_tokens_details?: { thinking_tokens: number } | null;
    };
}): AnthropicMessage {
    return {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: 'claude-haiku-4-5',
        stop_sequence: null,
        container: null,
        content: value.content as AnthropicMessage['content'],
        stop_reason: value.stop_reason,
        usage: {
            input_tokens: value.usage.input_tokens,
            output_tokens: value.usage.output_tokens,
            cache_creation: null,
            cache_creation_input_tokens:
                value.usage.cache_creation_input_tokens ?? null,
            cache_read_input_tokens:
                value.usage.cache_read_input_tokens ?? null,
            server_tool_use: null,
            service_tier: null,
            output_tokens_details: value.usage.output_tokens_details ?? null,
            input_tokens_details: null,
            cache_creation_tokens: null,
            cache_read_tokens: null,
            total_tokens: null,
            request_id: null,
            inference_geo: null,
        },
    } as unknown as AnthropicMessage;
}

describe('system message placement', () => {
    const laterSystemMessages: Message[] = [
        { role: 'system', content: 'A' },
        { role: 'user', content: 'Hi' },
        { role: 'system', content: 'B' },
    ];

    it('should keep a later system message in place on before-reply models', () => {
        const request = createStreamRequest('claude-opus-5-5', 4096, {
            messages: laterSystemMessages,
        });

        expect(request.system).toEqual([{ type: 'text', text: 'A' }]);
        expect(request.messages).toEqual([
            { role: 'user', content: 'Hi' },
            { role: 'system', content: 'B' },
        ]);
    });

    it('should reject a later system message on leading-only models', () => {
        expect(() =>
            createStreamRequest('claude-sonnet-4-6', 4096, {
                messages: laterSystemMessages,
            })
        ).toThrowError(UnsupportedSystemMessagePlacementError);
    });

    it('should reject a system message after an assistant message', () => {
        expect(() =>
            createStreamRequest('claude-opus-5-5', 4096, {
                messages: [
                    { role: 'user', content: 'Hi' },
                    {
                        role: 'assistant',
                        parts: [{ type: 'text', text: 'Hello!' }],
                    },
                    { role: 'system', content: 'B' },
                    { role: 'user', content: 'More' },
                ],
            })
        ).toThrowError(UnsupportedSystemMessagePlacementError);
    });

    it('should follow overridden capabilities', () => {
        expect(() =>
            createStreamRequest(
                'claude-opus-5-5',
                4096,
                { messages: laterSystemMessages },
                'anthropic',
                {
                    capabilities: {
                        ...getAnthropicModelCapabilities('claude-opus-5-5'),
                        messages: { systemPlacement: 'leading' },
                    },
                }
            )
        ).toThrowError(UnsupportedSystemMessagePlacementError);
    });

    it('should reject cache breakpoints Anthropic would refuse', () => {
        expect(() =>
            createStreamRequest('claude-opus-5-5', 4096, {
                messages: [
                    {
                        role: 'system',
                        content: 'A',
                        providerOptions: {
                            anthropic: { cacheControl: { type: 'ephemeral' } },
                        },
                    },
                    { role: 'user', content: 'Hi' },
                ],
                providerOptions: {
                    anthropic: {
                        cacheControl: { type: 'ephemeral', ttl: '1h' },
                    },
                },
            })
        ).toThrowError(ValidationError);
    });
});

describe('message cache breakpoints', () => {
    const cached = (ttl?: '5m' | '1h') => ({
        anthropic: {
            cacheControl:
                ttl === undefined
                    ? { type: 'ephemeral' as const }
                    : { type: 'ephemeral' as const, ttl },
        },
    });
    const toolCalls = (...ids: string[]): Message => ({
        role: 'assistant',
        parts: ids.map((id) => ({
            type: 'tool-call' as const,
            toolCall: { id, name: 'weather', arguments: {} },
        })),
    });

    it('should keep a marked user message after tool results in its own turn', () => {
        const request = createStreamRequest('claude-opus-5-5', 4096, {
            messages: [
                { role: 'user', content: 'Weather?' },
                toolCalls('tc_1'),
                { role: 'tool', toolCallId: 'tc_1', content: 'Sunny' },
                {
                    role: 'user',
                    content: 'And tomorrow?',
                    providerOptions: cached(),
                },
            ],
        });

        expect(request.messages.slice(2)).toEqual([
            {
                role: 'user',
                content: [
                    {
                        type: 'tool_result',
                        tool_use_id: 'tc_1',
                        content: 'Sunny',
                    },
                ],
            },
            {
                role: 'user',
                content: [
                    {
                        type: 'text',
                        text: 'And tomorrow?',
                        cache_control: { type: 'ephemeral' },
                    },
                ],
            },
        ]);
    });

    it('should only match request-level TTL against the last block of merged tool results', () => {
        const request = createStreamRequest('claude-opus-5-5', 4096, {
            messages: [
                { role: 'user', content: 'Weather?' },
                toolCalls('tc_1', 'tc_2'),
                {
                    role: 'tool',
                    toolCallId: 'tc_1',
                    content: 'Sunny',
                    providerOptions: cached('1h'),
                },
                { role: 'tool', toolCallId: 'tc_2', content: 'Rainy' },
            ],
            providerOptions: cached('5m'),
        });

        expect(request.messages.at(-1)?.content).toEqual([
            {
                type: 'tool_result',
                tool_use_id: 'tc_1',
                content: 'Sunny',
                cache_control: { type: 'ephemeral', ttl: '1h' },
            },
            { type: 'tool_result', tool_use_id: 'tc_2', content: 'Rainy' },
        ]);
    });

    it('should count user and tool result breakpoints toward the limit', () => {
        const messages: Message[] = [
            { role: 'system', content: 'Platform', providerOptions: cached() },
            { role: 'system', content: 'Tenant', providerOptions: cached() },
            { role: 'user', content: 'Weather?', providerOptions: cached() },
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'tool-call',
                        toolCall: {
                            id: 'tc_1',
                            name: 'weather',
                            arguments: {},
                        },
                    },
                ],
            },
            {
                role: 'tool',
                toolCallId: 'tc_1',
                content: 'Sunny',
                providerOptions: cached(),
            },
            { role: 'user', content: 'Thanks' },
        ];

        expect(() =>
            createStreamRequest('claude-opus-5-5', 4096, { messages })
        ).not.toThrow();
        expect(() =>
            createStreamRequest('claude-opus-5-5', 4096, {
                messages,
                providerOptions: cached(),
            })
        ).toThrowError(
            'Anthropic accepts at most 4 cache breakpoints per request, request-level cacheControl included; this request has 5.'
        );
    });

    it('should accept the agent tail pattern of three message breakpoints plus request-level caching', () => {
        const request = createStreamRequest('claude-opus-5-5', 4096, {
            messages: [
                {
                    role: 'system',
                    content: 'Platform',
                    providerOptions: cached(),
                },
                {
                    role: 'system',
                    content: 'Tenant',
                    providerOptions: cached(),
                },
                { role: 'user', content: 'Weather?' },
                {
                    role: 'assistant',
                    parts: [
                        {
                            type: 'tool-call',
                            toolCall: {
                                id: 'tc_1',
                                name: 'weather',
                                arguments: {},
                            },
                        },
                    ],
                },
                {
                    role: 'tool',
                    toolCallId: 'tc_1',
                    content: 'Sunny',
                    providerOptions: cached(),
                },
                {
                    role: 'assistant',
                    parts: [{ type: 'text', text: 'It is sunny.' }],
                },
                { role: 'user', content: 'Thanks' },
            ],
            providerOptions: cached(),
        });

        expect(request).toMatchObject({
            cache_control: { type: 'ephemeral' },
        });
        expect(request.messages[2]).toEqual({
            role: 'user',
            content: [
                {
                    type: 'tool_result',
                    tool_use_id: 'tc_1',
                    content: 'Sunny',
                    cache_control: { type: 'ephemeral' },
                },
            ],
        });
    });

    it('should reject a 1h user breakpoint after a 5m system breakpoint', () => {
        expect(() =>
            createStreamRequest('claude-opus-5-5', 4096, {
                messages: [
                    {
                        role: 'system',
                        content: 'Platform',
                        providerOptions: cached('5m'),
                    },
                    {
                        role: 'user',
                        content: 'Hi',
                        providerOptions: cached('1h'),
                    },
                ],
            })
        ).toThrowError(
            'Anthropic cache breakpoints must not increase in TTL: a 1h breakpoint cannot follow a 5m one. Message breakpoints apply in message order, request-level cacheControl last.'
        );
    });

    it('should reject a 1h tool result breakpoint after a 5m one in the same turn', () => {
        expect(() =>
            createStreamRequest('claude-opus-5-5', 4096, {
                messages: [
                    { role: 'user', content: 'Weather?' },
                    {
                        role: 'assistant',
                        parts: [
                            {
                                type: 'tool-call',
                                toolCall: {
                                    id: 'tc_1',
                                    name: 'weather',
                                    arguments: {},
                                },
                            },
                            {
                                type: 'tool-call',
                                toolCall: {
                                    id: 'tc_2',
                                    name: 'weather',
                                    arguments: {},
                                },
                            },
                        ],
                    },
                    {
                        role: 'tool',
                        toolCallId: 'tc_1',
                        content: 'Sunny',
                        providerOptions: cached('5m'),
                    },
                    {
                        role: 'tool',
                        toolCallId: 'tc_2',
                        content: 'Rainy',
                        providerOptions: cached('1h'),
                    },
                ],
            })
        ).toThrowError(ValidationError);
    });

    it('should require request-level cacheControl to match a breakpoint on the last user message', () => {
        const messages: Message[] = [
            { role: 'user', content: 'Hi', providerOptions: cached('1h') },
        ];

        expect(() =>
            createStreamRequest('claude-opus-5-5', 4096, {
                messages,
                providerOptions: cached('1h'),
            })
        ).not.toThrow();
        expect(() =>
            createStreamRequest('claude-opus-5-5', 4096, {
                messages,
                providerOptions: cached(),
            })
        ).toThrowError(
            'Request-level cacheControl (ttl 5m) targets the last message, whose own cacheControl has ttl 1h; Anthropic requires matching TTLs.'
        );
    });

    it('should require request-level cacheControl to match a breakpoint on the last tool result', () => {
        expect(() =>
            createStreamRequest('claude-opus-5-5', 4096, {
                messages: [
                    { role: 'user', content: 'Weather?' },
                    {
                        role: 'assistant',
                        parts: [
                            {
                                type: 'tool-call',
                                toolCall: {
                                    id: 'tc_1',
                                    name: 'weather',
                                    arguments: {},
                                },
                            },
                        ],
                    },
                    {
                        role: 'tool',
                        toolCallId: 'tc_1',
                        content: 'Sunny',
                        providerOptions: cached('1h'),
                    },
                ],
                providerOptions: cached('5m'),
            })
        ).toThrowError(
            'Request-level cacheControl (ttl 5m) targets the last message, whose own cacheControl has ttl 1h; Anthropic requires matching TTLs.'
        );
        expect(() =>
            createStreamRequest('claude-opus-5-5', 4096, {
                messages: [
                    { role: 'user', content: 'Weather?' },
                    toolCalls('tc_1'),
                    {
                        role: 'tool',
                        toolCallId: 'tc_1',
                        content: 'Sunny',
                        providerOptions: cached('1h'),
                    },
                ],
                providerOptions: cached('1h'),
            })
        ).not.toThrow();
    });
});

describe('validateCacheBreakpoints', () => {
    function validate(
        cacheTtls: Array<'5m' | '1h'>,
        requestTtl?: '5m' | '1h' | 'default',
        lastBlockCacheTtl?: '5m' | '1h'
    ) {
        validateCacheBreakpoints({
            cacheTtls,
            requestCacheControl:
                requestTtl === undefined
                    ? undefined
                    : requestTtl === 'default'
                      ? { type: 'ephemeral' }
                      : { type: 'ephemeral', ttl: requestTtl },
            lastBlockCacheTtl,
            providerId: 'anthropic',
        });
    }

    it('should accept a 1h breakpoint before 5m ones', () => {
        expect(() => validate(['1h', '5m'], 'default')).not.toThrow();
    });

    it('should reject a 1h breakpoint after a 5m one', () => {
        expect(() => validate(['5m', '1h'])).toThrowError(
            'Anthropic cache breakpoints must not increase in TTL: a 1h breakpoint cannot follow a 5m one. Message breakpoints apply in message order, request-level cacheControl last.'
        );
    });

    it('should reject a 1h request-level breakpoint after a 5m one', () => {
        expect(() => validate(['5m'], '1h')).toThrowError(ValidationError);
    });

    it('should accept four breakpoints and reject five', () => {
        expect(() => validate(['1h', '1h', '1h', '1h'])).not.toThrow();
        expect(() => validate(['1h', '1h', '1h', '1h'], '1h')).toThrowError(
            'Anthropic accepts at most 4 cache breakpoints per request, request-level cacheControl included; this request has 5.'
        );
        expect(() => validate(['1h', '1h', '1h', '1h', '1h'])).toThrowError(
            ValidationError
        );
    });

    it('should count request-level cacheControl even when it lands on a matching marked last block', () => {
        // Anthropic rejects 4 explicit breakpoints plus automatic caching as
        // 5 breakpoints, even when automatic caching lands on a marked block.
        expect(() =>
            validate(['1h', '1h', '1h', '1h'], '1h', '1h')
        ).toThrowError(
            'Anthropic accepts at most 4 cache breakpoints per request, request-level cacheControl included; this request has 5.'
        );
    });

    it('should require a matching TTL when request-level cacheControl targets a marked last block', () => {
        expect(() => validate(['5m'], 'default', '5m')).not.toThrow();
        expect(() => validate(['1h'], 'default', '1h')).toThrowError(
            'Request-level cacheControl (ttl 5m) targets the last message, whose own cacheControl has ttl 1h; Anthropic requires matching TTLs.'
        );
    });
});
