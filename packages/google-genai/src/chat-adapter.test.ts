import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
    FinishReason as GoogleFinishReason,
    FunctionCallingConfigMode,
    GenerateContentResponse,
} from '@google/genai';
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
import { getGoogleModelCapabilities } from './model-capabilities.ts';
import {
    defineTool,
    ToolSchemaStrictnessError,
    UnsupportedSystemMessagePlacementError,
    ValidationError,
    type GenerateOptions,
    type Message,
    type StreamEvent,
    type ToolSet,
    TEXT_ONLY_MODALITIES,
} from '@core-ai/core-ai';
import { toAsyncIterable } from '@core-ai/testing';

describe('convertMessages', () => {
    it('should extract system message into systemInstruction', () => {
        const messages: Message[] = [
            { role: 'system', content: 'You are helpful.' },
            { role: 'user', content: 'Hello' },
        ];

        const result = convertMessages(messages);
        expect(result.systemInstruction).toBe('You are helpful.');
        expect(result.contents).toEqual([
            {
                role: 'user',
                parts: [{ text: 'Hello' }],
            },
        ]);
    });

    it('should concatenate multiple system messages', () => {
        const messages: Message[] = [
            { role: 'system', content: 'Rule 1' },
            { role: 'system', content: 'Rule 2' },
            { role: 'user', content: 'Hello' },
        ];

        const result = convertMessages(messages);
        expect(result.systemInstruction).toBe('Rule 1\nRule 2');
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

        expect(result.systemInstruction).toBe('You are helpful.');
        expect(result.contents).toEqual([
            {
                role: 'user',
                parts: [{ text: 'Hello' }],
            },
        ]);
    });

    it('should convert user text, image, file, and audio parts', () => {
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
                            url: 'https://example.com/img.png?x=1',
                        },
                    },
                    {
                        type: 'file',
                        data: 'base64-content',
                        mimeType: 'application/pdf',
                        filename: 'doc.pdf',
                    },
                    {
                        type: 'image',
                        source: {
                            type: 'base64',
                            mediaType: 'image/jpeg',
                            data: 'base64-image',
                        },
                    },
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

        const result = convertMessages(messages);

        expect(result.contents).toEqual([
            {
                role: 'user',
                parts: [
                    { text: 'What is this?' },
                    {
                        fileData: {
                            fileUri: 'https://example.com/img.png?x=1',
                            mimeType: 'application/octet-stream',
                        },
                    },
                    {
                        inlineData: {
                            data: 'base64-content',
                            mimeType: 'application/pdf',
                        },
                    },
                    {
                        inlineData: {
                            data: 'base64-image',
                            mimeType: 'image/jpeg',
                        },
                    },
                    {
                        inlineData: {
                            data: 'base64-audio',
                            mimeType: 'audio/wav',
                        },
                    },
                ],
            },
        ]);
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

        expect(convertMessages(messages).contents).toEqual([
            {
                role: 'model',
                parts: [
                    {
                        functionCall: {
                            id: 'tc_1',
                            name: 'search',
                            args: { query: 'weather' },
                        },
                        thoughtSignature: 'skip_thought_signature_validator',
                    },
                ],
            },
        ]);
    });

    it('should replay a tool call thought signature', () => {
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
                        },
                        providerMetadata: {
                            google: { thoughtSignature: 'sig_fc' },
                        },
                    },
                ],
            },
        ];

        expect(convertMessages(messages).contents).toEqual([
            {
                role: 'model',
                parts: [
                    {
                        functionCall: {
                            id: 'tc_1',
                            name: 'search',
                            args: { query: 'weather' },
                        },
                        thoughtSignature: 'sig_fc',
                    },
                ],
            },
        ]);
    });

    it('should send a placeholder instead of a cross-provider tool call signature', () => {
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
                        },
                        providerMetadata: {
                            anthropic: { signature: 'sig_123' },
                        },
                    },
                ],
            },
        ];

        expect(convertMessages(messages).contents).toEqual([
            {
                role: 'model',
                parts: [
                    {
                        functionCall: {
                            id: 'tc_1',
                            name: 'search',
                            args: { query: 'weather' },
                        },
                        thoughtSignature: 'skip_thought_signature_validator',
                    },
                ],
            },
        ]);
    });

    it('should not add a placeholder to parallel tool calls Gemini signed once', () => {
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
                        },
                        providerMetadata: {
                            google: { thoughtSignature: 'sig_fc' },
                        },
                    },
                    {
                        type: 'tool-call',
                        toolCall: {
                            id: 'tc_2',
                            name: 'temperature',
                            arguments: { city: 'Berlin' },
                        },
                    },
                ],
            },
        ];

        expect(convertMessages(messages).contents).toEqual([
            {
                role: 'model',
                parts: [
                    {
                        functionCall: {
                            id: 'tc_1',
                            name: 'search',
                            args: { query: 'weather' },
                        },
                        thoughtSignature: 'sig_fc',
                    },
                    {
                        functionCall: {
                            id: 'tc_2',
                            name: 'temperature',
                            args: { city: 'Berlin' },
                        },
                    },
                ],
            },
        ]);
    });

    it('should convert a tool result message', () => {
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
                        },
                    },
                    {
                        type: 'tool-call',
                        toolCall: {
                            id: 'tc_2',
                            name: 'temperature',
                            arguments: { city: 'Berlin' },
                        },
                    },
                ],
            },
            {
                role: 'tool',
                toolCallId: 'tc_1',
                content: 'Sunny, 72F',
                metadata: { validated: true },
            },
            {
                role: 'tool',
                toolCallId: 'tc_2',
                content: '18C',
            },
        ];

        expect(convertMessages(messages).contents).toEqual([
            {
                role: 'model',
                parts: [
                    {
                        functionCall: {
                            id: 'tc_1',
                            name: 'search',
                            args: { query: 'weather' },
                        },
                        thoughtSignature: 'skip_thought_signature_validator',
                    },
                    {
                        functionCall: {
                            id: 'tc_2',
                            name: 'temperature',
                            args: { city: 'Berlin' },
                        },
                    },
                ],
            },
            {
                role: 'user',
                parts: [
                    {
                        functionResponse: {
                            id: 'tc_1',
                            name: 'search',
                            response: { output: 'Sunny, 72F' },
                        },
                    },
                    {
                        functionResponse: {
                            id: 'tc_2',
                            name: 'temperature',
                            response: { output: '18C' },
                        },
                    },
                ],
            },
        ]);
    });

    it('should mark tool errors in function response payload', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'tool-call',
                        toolCall: { id: 'tc_1', name: 'search', arguments: {} },
                    },
                ],
            },
            {
                role: 'tool',
                toolCallId: 'tc_1',
                content: 'timeout',
                isError: true,
            },
        ];

        const result = convertMessages(messages);
        const part = result.contents[1]?.parts?.[0];
        expect(part?.functionResponse?.response).toEqual({ error: 'timeout' });
    });
});

describe('convertTools', () => {
    it('should convert a tool set to Google format', () => {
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

        expect(result).toHaveLength(1);
        const firstTool = result[0];
        if (!firstTool?.functionDeclarations?.[0]) {
            throw new Error('Expected first function declaration');
        }

        expect(firstTool.functionDeclarations[0].name).toBe('search');
        expect(firstTool.functionDeclarations[0].description).toBe(
            'Search the web'
        );
        expect(
            firstTool.functionDeclarations[0].parametersJsonSchema
        ).toMatchObject({
            type: 'object',
            properties: {
                query: { type: 'string' },
            },
        });
    });
});

describe('strict tool schemas', () => {
    it('should reject explicit strict tools during request creation', () => {
        expect(() =>
            createGenerateRequest(
                'gemini-2.5-flash',
                {
                    messages: [{ role: 'user', content: 'Search' }],
                    tools: {
                        search: defineTool({
                            name: 'search',
                            description: 'Search the web',
                            parameters: z.object({ query: z.string() }),
                            strict: true,
                        }),
                    },
                },
                'google'
            )
        ).toThrowError(ToolSchemaStrictnessError);
    });

    it.each([
        ['false', { strict: false }],
        ['undefined', {}],
    ] as const)(
        'should leave request-wide tool choice unchanged when strict is %s',
        (_label, strictOption) => {
            const request = createGenerateRequest('gemini-2.5-flash', {
                messages: [{ role: 'user', content: 'Search' }],
                tools: {
                    search: defineTool({
                        name: 'search',
                        description: 'Search the web',
                        parameters: z.object({ query: z.string() }),
                        ...strictOption,
                    }),
                },
                toolChoice: 'auto',
            });

            expect(request.config?.toolConfig).toEqual({
                functionCallingConfig: {
                    mode: FunctionCallingConfigMode.AUTO,
                },
            });
            expect(request.config?.tools).toEqual([
                {
                    functionDeclarations: [
                        expect.objectContaining({
                            name: 'search',
                            description: 'Search the web',
                        }),
                    ],
                },
            ]);
        }
    );
});

describe('convertToolChoice', () => {
    it('should map core string choices to function calling config', () => {
        expect(convertToolChoice('auto')).toEqual({
            functionCallingConfig: { mode: FunctionCallingConfigMode.AUTO },
        });
        expect(convertToolChoice('none')).toEqual({
            functionCallingConfig: { mode: FunctionCallingConfigMode.NONE },
        });
        expect(convertToolChoice('required')).toEqual({
            functionCallingConfig: { mode: FunctionCallingConfigMode.ANY },
        });
    });

    it('should convert specific tool choice', () => {
        expect(
            convertToolChoice({
                type: 'tool',
                toolName: 'search',
            })
        ).toEqual({
            functionCallingConfig: {
                mode: FunctionCallingConfigMode.ANY,
                allowedFunctionNames: ['search'],
            },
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

describe('reasoning support', () => {
    it('should reconstruct assistant reasoning parts as thought parts', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'reasoning',
                        text: 'thinking',
                        metadata: { internal: true },
                        providerMetadata: {
                            google: { thoughtSignature: 'sig_1' },
                        },
                    },
                    {
                        type: 'text',
                        text: 'answer',
                    },
                ],
            },
        ];

        expect(convertMessages(messages).contents).toEqual([
            {
                role: 'model',
                parts: [
                    {
                        text: 'thinking',
                        thought: true,
                        thoughtSignature: 'sig_1',
                    },
                    {
                        text: 'answer',
                    },
                ],
            },
        ]);
    });

    it('should send cross-provider reasoning as a thought part without a signature', () => {
        const messages: Message[] = [
            {
                role: 'assistant',
                parts: [
                    {
                        type: 'reasoning',
                        text: 'step-by-step thought',
                        providerMetadata: {
                            anthropic: { signature: 'sig_123' },
                        },
                    },
                    { type: 'text', text: 'answer' },
                ],
            },
        ];

        expect(convertMessages(messages).contents).toEqual([
            {
                role: 'model',
                parts: [
                    { text: 'step-by-step thought', thought: true },
                    { text: 'answer' },
                ],
            },
        ]);
    });

    it('should send the native thinking level for a supported effort', () => {
        const request = createGenerateRequest('gemini-3.5-flash', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'medium' },
        });

        expect(request.config).toMatchObject({
            thinkingConfig: { thinkingLevel: 'MEDIUM' },
        });
    });

    it('should clamp an effort the model has no thinking level for', () => {
        const request = createGenerateRequest('gemini-3.8-flash', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'minimal' },
        });

        expect(request.config).toMatchObject({
            thinkingConfig: { thinkingLevel: 'LOW' },
        });
    });

    it.each(['gemini-4-carbon', 'gemini-4-argon'] as const)(
        'should map reasoning config to thinkingLevel for %s',
        (modelId) => {
            const request = createGenerateRequest(modelId, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'medium' },
            });

            expect(request.config).toMatchObject({
                thinkingConfig: {
                    thinkingLevel: 'MEDIUM',
                    includeThoughts: true,
                },
            });
            expect(request.config).not.toHaveProperty('temperature');
            expect(request.config).not.toHaveProperty('topP');
            expect(request.config).not.toHaveProperty('topK');
        }
    );

    it.each([
        ['gemini-4-carbon', 'minimal', 'LOW'],
        ['gemini-4-carbon', 'max', 'HIGH'],
        ['gemini-4-argon', 'minimal', 'LOW'],
        ['gemini-4-argon', 'max', 'HIGH'],
    ] as const)(
        'should clamp %s effort %s to thinking level %s',
        (modelId, effort, level) => {
            const request = createGenerateRequest(modelId, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort },
            });

            expect(request.config).toMatchObject({
                thinkingConfig: { thinkingLevel: level },
            });
        }
    );

    it.each([
        ['gemini-4-hydrogen', 'minimal', 'LOW'],
        ['gemini-4-hydrogen', 'high', 'HIGH'],
        ['gemini-4-hydrogen', 'max', 'XHIGH'],
        ['gemini-4-neon', 'minimal', 'LOW'],
        ['gemini-4-neon', 'high', 'HIGH'],
        ['gemini-4-neon', 'max', 'XHIGH'],
        ['gemini-4-neon-cyber-permissive', 'minimal', 'LOW'],
        ['gemini-4-neon-cyber-permissive', 'high', 'HIGH'],
        ['gemini-4-neon-cyber-permissive', 'max', 'XHIGH'],
        ['gemini-helium', 'minimal', 'MINIMAL'],
        ['gemini-helium', 'high', 'HIGH'],
        ['gemini-helium', 'max', 'XHIGH'],
    ] as const)(
        'should map %s effort %s to thinking level %s',
        (modelId, effort, level) => {
            const request = createGenerateRequest(modelId, {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort },
            });

            expect(request.config).toMatchObject({
                thinkingConfig: {
                    thinkingLevel: level,
                    includeThoughts: true,
                },
            });
        }
    );

    it.each([
        ['temperature', 'gemini-4-hydrogen', 0.2],
        ['topP', 'gemini-4-hydrogen', 0.5],
        ['temperature', 'gemini-4-neon', 0.2],
        ['topP', 'gemini-4-neon', 0.5],
        ['temperature', 'gemini-4-neon-cyber-permissive', 0.2],
        ['topP', 'gemini-4-neon-cyber-permissive', 0.5],
        ['temperature', 'gemini-helium', 0.2],
        ['topP', 'gemini-helium', 0.5],
    ] as const)('should reject %s for %s', (name, modelId, value) => {
        expect(() =>
            createGenerateRequest(modelId, {
                messages: [{ role: 'user', content: 'Hi' }],
                [name]: value,
            })
        ).toThrowError(
            new RegExp(`Google model "${modelId}" does not support ${name}`)
        );
    });

    it.each([
        ['temperature', 'gemini-4-carbon'],
        ['topP', 'gemini-4-carbon'],
        ['temperature', 'gemini-4-argon'],
        ['topP', 'gemini-4-argon'],
    ] as const)('should reject %s for %s', (name, modelId) => {
        expect(() =>
            createGenerateRequest(modelId, {
                messages: [{ role: 'user', content: 'Hi' }],
                [name]: 0.2,
            })
        ).toThrowError(
            new RegExp(`Google model "${modelId}" does not support ${name}`)
        );
    });

    it.each([
        ['topK', 'gemini-4-carbon', 24],
        ['frequencyPenalty', 'gemini-4-carbon', 0.5],
        ['presencePenalty', 'gemini-4-carbon', 0.3],
        ['topK', 'gemini-4-argon', 24],
        ['frequencyPenalty', 'gemini-4-argon', 0.5],
        ['presencePenalty', 'gemini-4-argon', 0.3],
    ] as const)(
        'should reject %s for %s under the provider key',
        (name, modelId, value) => {
            expect(() =>
                createGenerateRequest(
                    modelId,
                    {
                        messages: [{ role: 'user', content: 'Hi' }],
                        providerOptions: { 'google-vertex': { [name]: value } },
                    },
                    'google-vertex'
                )
            ).toThrowError(new RegExp(`does not support ${name}`));
        }
    );

    it('should ignore restricted options addressed to another provider on Gemini 4 Argon', () => {
        const request = createGenerateRequest(
            'gemini-4-argon',
            {
                messages: [{ role: 'user', content: 'Hi' }],
                providerOptions: {
                    google: { topK: 24, frequencyPenalty: 0.5 },
                },
            },
            'google-vertex'
        );

        expect(request.config).not.toHaveProperty('topK');
        expect(request.config).not.toHaveProperty('frequencyPenalty');
    });

    it('should still send non-sampling provider options for Gemini 4 Argon', () => {
        const request = createGenerateRequest('gemini-4-argon', {
            messages: [{ role: 'user', content: 'Hi' }],
            maxTokens: 1024,
            providerOptions: {
                google: {
                    stopSequences: ['END'],
                    seed: 7,
                },
            },
        });

        expect(request.config).toMatchObject({
            maxOutputTokens: 1024,
            stopSequences: ['END'],
            seed: 7,
        });
    });

    it('should still send temperature for Gemini 3', () => {
        const request = createGenerateRequest('gemini-3.1-pro-preview', {
            messages: [{ role: 'user', content: 'Hi' }],
            temperature: 0.2,
            reasoning: { effort: 'high' },
        });

        expect(request.config).toMatchObject({
            temperature: 0.2,
            thinkingConfig: { thinkingLevel: 'HIGH' },
        });
    });

    it('should map reasoning config to thinkingLevel for Gemini 3', () => {
        const request = createGenerateRequest('gemini-3.1-pro-preview', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'high' },
        });

        expect(request.config).toMatchObject({
            thinkingConfig: {
                thinkingLevel: 'HIGH',
                includeThoughts: true,
            },
        });
    });

    it('should map reasoning config to thinkingBudget for Gemini 2.5', () => {
        const request = createGenerateRequest('gemini-2.5-pro', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'low' },
        });

        expect(request.config).toMatchObject({
            thinkingConfig: {
                thinkingBudget: 4096,
                includeThoughts: true,
            },
        });
    });

    it('should leave maxOutputTokens unset when maxTokens is omitted', () => {
        const request = createGenerateRequest('gemini-2.5-pro', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'max' },
        });

        expect(request.config).not.toHaveProperty('maxOutputTokens');
        expect(request.config).toMatchObject({
            thinkingConfig: { thinkingBudget: 32_768 },
        });
    });

    it('should use the Flash budget range for Gemini 2.5 Flash', () => {
        const request = createGenerateRequest('gemini-2.5-flash', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'max' },
        });

        expect(request.config).toMatchObject({
            thinkingConfig: { thinkingBudget: 24_576 },
        });
    });

    it('should send the thinking budget unchanged when maxTokens holds it', () => {
        const request = createGenerateRequest('gemini-2.5-pro', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'max' },
            maxTokens: 40_000,
        });

        expect(request.config).toMatchObject({
            maxOutputTokens: 40_000,
            thinkingConfig: { thinkingBudget: 32_768 },
        });
    });

    it('should reject a maxTokens that cannot hold the thinking budget', () => {
        expect(() =>
            createGenerateRequest('gemini-2.5-pro', {
                messages: [{ role: 'user', content: 'Hi' }],
                reasoning: { effort: 'max' },
                maxTokens: 32_768,
            })
        ).toThrowError(
            /needs maxTokens above the 32768-token thinking budget of reasoning effort "max", but maxTokens is 32768/
        );
    });

    it('should not reject small limits for thinking-level models', () => {
        const request = createGenerateRequest('gemini-3.1-pro-preview', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'high' },
            maxTokens: 1000,
        });

        expect(request.config).toMatchObject({
            maxOutputTokens: 1000,
            thinkingConfig: { thinkingLevel: 'HIGH' },
        });
    });

    it('should not allow provider reasoning config overrides', () => {
        const request = createGenerateRequest('gemini-3.1-pro-preview', {
            messages: [{ role: 'user', content: 'Hi' }],
            reasoning: { effort: 'high' },
        });

        expect(request.config).toMatchObject({
            thinkingConfig: {
                thinkingLevel: 'HIGH',
                includeThoughts: true,
            },
        });
    });

    it('should map namespaced google sampling provider options', () => {
        const request = createGenerateRequest('gemini-2.5-pro', {
            messages: [{ role: 'user', content: 'Hi' }],
            providerOptions: {
                google: {
                    stopSequences: ['END'],
                    frequencyPenalty: 0.1,
                    presencePenalty: 0.2,
                    topK: 24,
                },
            },
        });

        expect(request.config).toMatchObject({
            stopSequences: ['END'],
            frequencyPenalty: 0.1,
            presencePenalty: 0.2,
            topK: 24,
        });
    });

    describe.each([
        { providerId: 'google', foreignKey: 'google-vertex' },
        { providerId: 'google-vertex', foreignKey: 'google' },
    ])(
        'provider options for provider id $providerId',
        ({ providerId, foreignKey }) => {
            const messages = [{ role: 'user' as const, content: 'Hi' }];

            it('should read options under its own key', () => {
                const request = createGenerateRequest(
                    'gemini-2.5-pro',
                    {
                        messages,
                        providerOptions: { [providerId]: { topK: 24 } },
                    },
                    providerId
                );

                expect(request.config).toMatchObject({ topK: 24 });
            });

            it('should ignore options under a foreign key', () => {
                const request = createGenerateRequest(
                    'gemini-2.5-pro',
                    {
                        messages,
                        providerOptions: {
                            [foreignKey]: { topK: 24, unknown: true },
                        },
                    },
                    providerId
                );

                expect(request.config).not.toHaveProperty('topK');
            });
        }
    );

    it('should reject invalid google provider options', () => {
        const invalidProviderOptions = {
            google: { topK: '24' },
        } as unknown as GenerateOptions['providerOptions'];

        expect(() =>
            createGenerateRequest('gemini-2.5-pro', {
                messages: [{ role: 'user', content: 'Hi' }],
                providerOptions: invalidProviderOptions,
            })
        ).toThrowError(/expected number/);
    });

    it('should honor capabilities supplied by a wrapping provider', () => {
        const textOnly = {
            ...getGoogleModelCapabilities('gemini-2.5-pro'),
            modalities: TEXT_ONLY_MODALITIES,
        };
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

        expect(() =>
            createGenerateRequest('gemini-2.5-pro', { messages }, 'google', {
                capabilities: textOnly,
            })
        ).toThrowError(ValidationError);
    });

    it('should reject null google provider options', () => {
        const invalidProviderOptions = {
            google: null,
        } as unknown as GenerateOptions['providerOptions'];

        expect(() =>
            createGenerateRequest('gemini-2.5-pro', {
                messages: [{ role: 'user', content: 'Hi' }],
                providerOptions: invalidProviderOptions,
            })
        ).toThrowError(/expected object, received null/);
    });

    it('should reject raw google config on generate requests', () => {
        const invalidProviderOptions = {
            google: {
                config: {
                    thinkingConfig: {
                        thinkingLevel: 'LOW',
                    },
                },
            },
        } as unknown as GenerateOptions['providerOptions'];

        expect(() =>
            createGenerateRequest('gemini-2.5-pro', {
                messages: [{ role: 'user', content: 'Hi' }],
                providerOptions: invalidProviderOptions,
            })
        ).toThrowError(/unrecognized_keys/);
    });

    it('should extract reasoning parts from thought response parts', () => {
        const response = asGenerateContentResponse({
            candidates: [
                {
                    finishReason: GoogleFinishReason.STOP,
                    content: {
                        role: 'model',
                        parts: [
                            {
                                text: 'internal thought',
                                thought: true,
                                thoughtSignature: 'sig_1',
                            },
                            {
                                text: 'final answer',
                                thought: false,
                            },
                        ],
                    },
                },
            ],
            usageMetadata: {
                promptTokenCount: 10,
                candidatesTokenCount: 2,
                thoughtsTokenCount: 1,
                totalTokenCount: 13,
            },
        });

        const result = mapGenerateResponse(response);
        expect(result.reasoning).toBe('internal thought');
        expect(result.content).toBe('final answer');
        expect(result.parts[0]).toEqual({
            type: 'reasoning',
            text: 'internal thought',
            providerMetadata: {
                google: { thoughtSignature: 'sig_1' },
            },
        });
        expect(result.usage.outputTokenDetails.reasoningTokens).toBe(1);
    });

    it('should skip empty thought text in response parts', () => {
        const response = asGenerateContentResponse({
            candidates: [
                {
                    finishReason: GoogleFinishReason.STOP,
                    content: {
                        role: 'model',
                        parts: [
                            { text: '', thought: true },
                            { text: 'answer', thought: false },
                        ],
                    },
                },
            ],
            usageMetadata: {
                promptTokenCount: 10,
                candidatesTokenCount: 2,
                totalTokenCount: 12,
            },
        });

        const result = mapGenerateResponse(response);
        expect(result.reasoning).toBeNull();
        expect(result.parts).toEqual([{ type: 'text', text: 'answer' }]);
    });

    it('should attach a trailing empty-thought signature to the prior reasoning part', () => {
        const response = asGenerateContentResponse({
            candidates: [
                {
                    finishReason: GoogleFinishReason.STOP,
                    content: {
                        role: 'model',
                        parts: [
                            { text: 'internal thought', thought: true },
                            {
                                text: '',
                                thought: true,
                                thoughtSignature: 'sig_trailing',
                            },
                            { text: 'final answer', thought: false },
                        ],
                    },
                },
            ],
        });

        expect(mapGenerateResponse(response).parts).toEqual([
            {
                type: 'reasoning',
                text: 'internal thought',
                providerMetadata: {
                    google: { thoughtSignature: 'sig_trailing' },
                },
            },
            { type: 'text', text: 'final answer' },
        ]);
    });

    it('should emit reasoning events for thought deltas in streams', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<GenerateContentResponse>([
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [{ text: 'reason ', thought: true }],
                            },
                        },
                    ],
                }),
                asGenerateContentResponse({
                    text: 'answer',
                    candidates: [{ finishReason: GoogleFinishReason.STOP }],
                    usageMetadata: {
                        promptTokenCount: 10,
                        candidatesTokenCount: 2,
                        totalTokenCount: 12,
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

    it('should emit reasoning-end before tool-call events in stream', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<GenerateContentResponse>([
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [{ text: 'thinking', thought: true }],
                            },
                        },
                    ],
                }),
                asGenerateContentResponse({
                    candidates: [{ finishReason: GoogleFinishReason.STOP }],
                    functionCalls: [
                        {
                            name: 'search',
                            args: { q: 'test' },
                        },
                    ],
                    usageMetadata: {
                        promptTokenCount: 10,
                        candidatesTokenCount: 2,
                        totalTokenCount: 12,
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

    it('should handle multiple thought deltas across chunks', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<GenerateContentResponse>([
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [{ text: 'first ', thought: true }],
                            },
                        },
                    ],
                }),
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [{ text: 'second ', thought: true }],
                            },
                        },
                    ],
                }),
                asGenerateContentResponse({
                    text: 'answer',
                    candidates: [{ finishReason: GoogleFinishReason.STOP }],
                    usageMetadata: {
                        promptTokenCount: 10,
                        candidatesTokenCount: 2,
                        totalTokenCount: 12,
                    },
                }),
            ])
        )) {
            events.push(event);
        }

        expect(events.map((e) => e.type)).toEqual([
            'reasoning-start',
            'reasoning-delta',
            'reasoning-delta',
            'reasoning-end',
            'text-start',
            'text-delta',
            'text-end',
            'finish',
        ]);
        expect(events[1]).toMatchObject({ text: 'first ' });
        expect(events[2]).toMatchObject({ text: 'second ' });
    });

    it('should close reasoning at end of stream when only thinking is present', async () => {
        const events = [];
        for await (const event of transformStream(
            toAsyncIterable<GenerateContentResponse>([
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [
                                    { text: 'only reasoning', thought: true },
                                ],
                            },
                        },
                    ],
                }),
                asGenerateContentResponse({
                    candidates: [{ finishReason: GoogleFinishReason.STOP }],
                    usageMetadata: {
                        promptTokenCount: 10,
                        candidatesTokenCount: 1,
                        totalTokenCount: 11,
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

    it('should emit a thought signature on reasoning-end in streams', async () => {
        const events: StreamEvent[] = [];
        for await (const event of transformStream(
            toAsyncIterable<GenerateContentResponse>([
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [{ text: 'thinking', thought: true }],
                            },
                        },
                    ],
                }),
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [
                                    {
                                        text: '',
                                        thought: true,
                                        thoughtSignature: 'sig_thought',
                                    },
                                ],
                            },
                            finishReason: GoogleFinishReason.STOP,
                        },
                    ],
                    usageMetadata: {
                        promptTokenCount: 10,
                        candidatesTokenCount: 1,
                        totalTokenCount: 11,
                    },
                }),
            ])
        )) {
            events.push(event);
        }

        expect(events.find((event) => event.type === 'reasoning-end')).toEqual({
            type: 'reasoning-end',
            providerMetadata: {
                google: { thoughtSignature: 'sig_thought' },
            },
        });
    });

    it('should capture a same-chunk trailing empty-thought signature before text', async () => {
        const events: StreamEvent[] = [];
        for await (const event of transformStream(
            toAsyncIterable<GenerateContentResponse>([
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [
                                    { text: 'thinking', thought: true },
                                    {
                                        text: '',
                                        thought: true,
                                        thoughtSignature: 'sig_same_chunk',
                                    },
                                ],
                            },
                        },
                    ],
                }),
                asGenerateContentResponse({
                    text: 'answer',
                    candidates: [{ finishReason: GoogleFinishReason.STOP }],
                }),
            ])
        )) {
            events.push(event);
        }

        expect(events.find((event) => event.type === 'reasoning-end')).toEqual({
            type: 'reasoning-end',
            providerMetadata: {
                google: { thoughtSignature: 'sig_same_chunk' },
            },
        });
    });

    it('should not attach a late empty-thought signature to a later reasoning block', async () => {
        const events: StreamEvent[] = [];
        for await (const event of transformStream(
            toAsyncIterable<GenerateContentResponse>([
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [{ text: 'first', thought: true }],
                            },
                        },
                    ],
                }),
                asGenerateContentResponse({
                    text: 'mid',
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [{ text: 'mid', thought: false }],
                            },
                        },
                    ],
                }),
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [
                                    {
                                        text: '',
                                        thought: true,
                                        thoughtSignature: 'sig_late',
                                    },
                                ],
                            },
                        },
                    ],
                }),
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [{ text: 'second', thought: true }],
                            },
                            finishReason: GoogleFinishReason.STOP,
                        },
                    ],
                }),
            ])
        )) {
            events.push(event);
        }

        const reasoningEnds = events.filter(
            (event) => event.type === 'reasoning-end'
        );
        expect(reasoningEnds).toHaveLength(2);
        expect(reasoningEnds[0]).toEqual({
            type: 'reasoning-end',
            providerMetadata: { google: {} },
        });
        expect(reasoningEnds[1]).toEqual({
            type: 'reasoning-end',
            providerMetadata: { google: {} },
        });
        expect(JSON.stringify(events)).not.toContain('sig_late');
    });
});

describe('tool call thought signatures', () => {
    it('should stream text next to function calls without using the SDK text getter', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const response = asGenerateContentResponse({
            candidates: [
                {
                    content: {
                        role: 'model',
                        parts: [
                            { text: 'Looking that up.' },
                            {
                                functionCall: {
                                    id: 'tc_1',
                                    name: 'search',
                                    args: { query: 'weather' },
                                },
                            },
                        ],
                    },
                    finishReason: GoogleFinishReason.STOP,
                },
            ],
            usageMetadata: {
                promptTokenCount: 10,
                candidatesTokenCount: 2,
                totalTokenCount: 12,
            },
        });
        Object.defineProperty(response, 'text', {
            configurable: true,
            get() {
                console.warn(
                    'there are non-text parts functionCall in the response, returning concatenation of all text parts. Please refer to the non text parts for a full response from model.'
                );
                return 'Looking that up.';
            },
        });

        const events: StreamEvent[] = [];
        for await (const event of transformStream(
            toAsyncIterable<GenerateContentResponse>([response])
        )) {
            events.push(event);
        }

        expect(events.map((event) => event.type)).toEqual([
            'text-start',
            'text-delta',
            'text-end',
            'tool-call-start',
            'tool-call-delta',
            'tool-call-end',
            'finish',
        ]);
        expect(events).toContainEqual({
            type: 'text-delta',
            text: 'Looking that up.',
        });
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });

    it('should extract a thought signature from a function call response part', () => {
        const response = asGenerateContentResponse({
            candidates: [
                {
                    finishReason: GoogleFinishReason.STOP,
                    content: {
                        role: 'model',
                        parts: [
                            {
                                functionCall: {
                                    id: 'tc_1',
                                    name: 'search',
                                    args: { query: 'weather' },
                                },
                                thoughtSignature: 'sig_fc',
                            },
                        ],
                    },
                },
            ],
        });

        expect(mapGenerateResponse(response).parts).toEqual([
            {
                type: 'tool-call',
                toolCall: {
                    id: 'tc_1',
                    name: 'search',
                    arguments: { query: 'weather' },
                },
                providerMetadata: {
                    google: { thoughtSignature: 'sig_fc' },
                },
            },
        ]);
    });

    it('should emit a thought signature on tool-call-end in streams', async () => {
        const events: StreamEvent[] = [];
        for await (const event of transformStream(
            toAsyncIterable<GenerateContentResponse>([
                asGenerateContentResponse({
                    candidates: [
                        {
                            content: {
                                role: 'model',
                                parts: [
                                    {
                                        functionCall: {
                                            id: 'tc_1',
                                            name: 'search',
                                            args: { query: 'weather' },
                                        },
                                        thoughtSignature: 'sig_fc',
                                    },
                                ],
                            },
                            finishReason: GoogleFinishReason.STOP,
                        },
                    ],
                    usageMetadata: {
                        promptTokenCount: 10,
                        candidatesTokenCount: 2,
                        totalTokenCount: 12,
                    },
                }),
            ])
        )) {
            events.push(event);
        }

        expect(events.find((event) => event.type === 'tool-call-end')).toEqual({
            type: 'tool-call-end',
            toolCall: {
                id: 'tc_1',
                name: 'search',
                arguments: { query: 'weather' },
            },
            providerMetadata: { google: { thoughtSignature: 'sig_fc' } },
        });
    });
});

describe('function calls without ids', () => {
    // A real SDK response, whose `functionCalls` getter repeats the calls of
    // the candidate parts.
    function createCallResponse(
        ...functionCalls: {
            id?: string;
            name: string;
            args: Record<string, unknown>;
        }[]
    ): GenerateContentResponse {
        return Object.assign(new GenerateContentResponse(), {
            candidates: [
                {
                    finishReason: GoogleFinishReason.STOP,
                    content: {
                        role: 'model',
                        parts: functionCalls.map((functionCall) => ({
                            functionCall,
                        })),
                    },
                },
            ],
        });
    }

    it('should give parallel calls distinct ids without duplicating them', () => {
        const { toolCalls } = mapGenerateResponse(
            createCallResponse(
                { name: 'search', args: { query: 'weather' } },
                { name: 'search', args: { query: 'news' } }
            )
        );

        expect(toolCalls).toEqual([
            expect.objectContaining({ arguments: { query: 'weather' } }),
            expect.objectContaining({ arguments: { query: 'news' } }),
        ]);
        expect(toolCalls[0]?.id).not.toBe(toolCalls[1]?.id);
    });

    it('should give calls with empty ids distinct ids', () => {
        const { toolCalls } = mapGenerateResponse(
            createCallResponse(
                { id: '', name: 'search', args: { query: 'weather' } },
                { id: '', name: 'search', args: { query: 'news' } }
            )
        );

        expect(toolCalls).toHaveLength(2);
        expect(toolCalls[0]?.id).toMatch(/^call_/);
        expect(toolCalls[0]?.id).not.toBe(toolCalls[1]?.id);
    });

    it('should give calls of different responses distinct ids', () => {
        const call = { name: 'search', args: { query: 'weather' } };
        const [first] = mapGenerateResponse(createCallResponse(call)).toolCalls;
        const [second] = mapGenerateResponse(
            createCallResponse(call)
        ).toolCalls;

        expect(first?.id).toEqual(expect.any(String));
        expect(first?.id).not.toBe(second?.id);
    });

    it('should keep calls streamed in separate chunks apart', async () => {
        const events: StreamEvent[] = [];
        for await (const event of transformStream(
            toAsyncIterable<GenerateContentResponse>([
                createCallResponse({ name: 'search', args: { query: 'a' } }),
                createCallResponse({ name: 'lookup', args: { id: 'b' } }),
            ])
        )) {
            events.push(event);
        }

        const ends = events.flatMap((event) =>
            event.type === 'tool-call-end' ? [event.toolCall] : []
        );
        expect(ends).toEqual([
            expect.objectContaining({
                name: 'search',
                arguments: { query: 'a' },
            }),
            expect.objectContaining({ name: 'lookup', arguments: { id: 'b' } }),
        ]);
        expect(ends[0]?.id).not.toBe(ends[1]?.id);
    });
});

function asGenerateContentResponse(
    value: Partial<GenerateContentResponse>
): GenerateContentResponse {
    return {
        candidates: [],
        ...value,
    } as GenerateContentResponse;
}

describe('system message placement', () => {
    it('should reject a later system message before building the request', () => {
        expect(() =>
            createGenerateRequest('gemini-2.5-flash', {
                messages: [
                    { role: 'user', content: 'Hi' },
                    {
                        role: 'assistant',
                        parts: [{ type: 'text', text: 'Hello!' }],
                    },
                    { role: 'system', content: 'Be brief.' },
                    { role: 'user', content: 'How are you?' },
                ],
            })
        ).toThrowError(UnsupportedSystemMessagePlacementError);
    });

    it('should keep leading system messages in the system instruction', () => {
        const request = createGenerateRequest('gemini-2.5-flash', {
            messages: [
                { role: 'system', content: 'Be brief.' },
                { role: 'user', content: 'Hi' },
            ],
        });

        expect(request.config?.systemInstruction).toBe('Be brief.');
    });
});
