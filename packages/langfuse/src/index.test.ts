import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
    defineTool,
    embed,
    generate,
    generateImage,
    generateObject,
    stream,
    streamObject,
    toJsonSchema,
    wrapChatModel,
    wrapEmbeddingModel,
    wrapImageModel,
    MULTIMODAL_INPUT_MODALITIES,
    UNSUPPORTED_TOOL_SCHEMA_STRICTNESS,
} from '@core-ai/core-ai';
import type {
    ChatModel,
    ChatOutputTokenDetails,
    ChatStream,
    EmbeddingModel,
    GenerateObjectResult,
    GenerateResult,
    ImageModel,
    ObjectStream,
    ObjectStreamEvent,
    StreamEvent,
} from '@core-ai/core-ai';

type MockObservation = {
    update: ReturnType<typeof vi.fn>;
    end: ReturnType<typeof vi.fn>;
};

type StartActiveObservationOptions = {
    asType?: string;
    endOnExit?: boolean;
};

type StartActiveObservationImplementation = (
    name: string,
    fn: (observation: MockObservation) => Promise<unknown> | unknown,
    options?: StartActiveObservationOptions
) => Promise<unknown> | unknown;

const { startActiveObservationMock } = vi.hoisted(() => ({
    startActiveObservationMock: vi.fn<StartActiveObservationImplementation>(),
}));

vi.mock('@langfuse/tracing', () => ({
    startActiveObservation: startActiveObservationMock,
}));

import {
    createLangfuseEmbeddingMiddleware,
    createLangfuseImageMiddleware,
    createLangfuseMiddleware,
} from './index.ts';

async function* finishEvents(): AsyncIterable<{
    type: 'finish';
    finishReason: 'stop';
    usage: {
        inputTokens: number;
        outputTokens: number;
        inputTokenDetails: {
            cacheReadTokens: number;
            cacheWriteTokens: number;
        };
        outputTokenDetails: ChatOutputTokenDetails;
    };
}> {
    yield {
        type: 'finish',
        finishReason: 'stop',
        usage: {
            inputTokens: 1,
            outputTokens: 1,
            inputTokenDetails: {
                cacheReadTokens: 0,
                cacheWriteTokens: 0,
            },
            outputTokenDetails: {},
        },
    };
}

function createChatUsage(): GenerateResult['usage'] {
    return {
        inputTokens: 5,
        outputTokens: 3,
        inputTokenDetails: {
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
        },
        outputTokenDetails: {},
    };
}

function createGenerateResult(content: string): GenerateResult {
    return {
        parts: [{ type: 'text', text: content }],
        content,
        reasoning: null,
        toolCalls: [],
        discoveryCalls: [],
        finishReason: 'stop',
        usage: createChatUsage(),
    };
}

function createDeferred<T>(): {
    promise: Promise<T>;
    resolve(value: T): void;
    reject(error: unknown): void;
} {
    let resolve: ((value: T) => void) | undefined;
    let reject: ((error: unknown) => void) | undefined;

    return {
        promise: new Promise<T>((resolvePromise, rejectPromise) => {
            resolve = resolvePromise;
            reject = rejectPromise;
        }),
        resolve(value: T) {
            resolve?.(value);
        },
        reject(error: unknown) {
            reject?.(error);
        },
    };
}

function expectDefined<T>(value: T | undefined): T {
    expect(value).toBeDefined();

    if (value === undefined) {
        throw new Error('expected value to be defined');
    }

    return value;
}

function createMockChatModel(
    overrides?: Partial<{
        generate: ChatModel['generate'];
        stream: ChatModel['stream'];
        generateObject: ChatModel['generateObject'];
        streamObject: ChatModel['streamObject'];
    }>
): ChatModel {
    return {
        provider: 'test',
        modelId: 'test-model',
        capabilities: {
            reasoning: {
                mode: 'unsupported',
                supportedEfforts: [],
                restrictsSamplingParams: false,
                supportedToolChoices: ['auto', 'none', 'required', 'tool'],
            },
            modalities: MULTIMODAL_INPUT_MODALITIES,
            tools: {
                strictSchemas: UNSUPPORTED_TOOL_SCHEMA_STRICTNESS,
                toolDiscovery: 'emulated',
            },
            messages: { systemPlacement: 'anywhere' },
        },
        generate:
            overrides?.generate ??
            vi.fn(async () => createGenerateResult('Hello')),
        stream:
            overrides?.stream ??
            vi.fn(async () => {
                throw new Error('not implemented');
            }),
        generateObject:
            overrides?.generateObject ??
            (vi.fn(async () => {
                throw new Error('not implemented');
            }) as ChatModel['generateObject']),
        streamObject:
            overrides?.streamObject ??
            (vi.fn(async () => {
                throw new Error('not implemented');
            }) as ChatModel['streamObject']),
    };
}

describe('@core-ai/langfuse', () => {
    let observations: MockObservation[];

    beforeEach(() => {
        observations = [];

        startActiveObservationMock.mockImplementation(
            async (_name, fn, options) => {
                const observation: MockObservation = {
                    update: vi.fn(),
                    end: vi.fn(),
                };
                observations.push(observation);

                try {
                    const result = await fn(observation);

                    if (options?.endOnExit !== false) {
                        observation.end();
                    }

                    return result;
                } catch (error) {
                    if (options?.endOnExit !== false) {
                        observation.end();
                    }

                    throw error;
                }
            }
        );
    });

    afterEach(() => {
        startActiveObservationMock.mockReset();
    });

    it('records generate observations with model parameters, metadata, usage, and output', async () => {
        const model = createMockChatModel();
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware({ recordContent: true }),
        });

        await generate({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Hi' }],
            temperature: 0.3,
            maxTokens: 100,
            topP: 0.9,
            metadata: {
                functionId: 'generate-test',
                team: 'ai',
            },
        });

        const observation = expectDefined(observations[0]);

        expect(startActiveObservationMock).toHaveBeenCalledWith(
            'chat test-model',
            expect.any(Function),
            { asType: 'generation' }
        );
        expect(observation.update).toHaveBeenNthCalledWith(1, {
            model: 'test-model',
            modelParameters: {
                temperature: 0.3,
                maxTokens: 100,
                topP: 0.9,
            },
            metadata: {
                functionId: 'generate-test',
                team: 'ai',
            },
            input: [{ role: 'user', content: 'Hi' }],
        });
        expect(observation.update).toHaveBeenNthCalledWith(2, {
            usageDetails: {
                input: 5,
                output: 3,
                input_cache_read: 0,
                input_cache_creation: 0,
            },
            output: {
                content: 'Hello',
                parts: [{ type: 'text', text: 'Hello' }],
                toolCalls: [],
                discoveryCalls: [],
                finishReason: 'stop',
            },
        });
        expect(observation.end).toHaveBeenCalledTimes(1);
    });

    it('adds middleware metadata to every observation, with call metadata winning', async () => {
        // Arrange
        const wrappedModel = wrapChatModel({
            model: createMockChatModel(),
            middleware: createLangfuseMiddleware({
                metadata: { dataRegion: 'eu', team: 'default' },
            }),
        });

        // Act
        await generate({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Hi' }],
        });
        await generate({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Hi' }],
            metadata: { team: 'ai' },
        });

        // Assert
        expect(expectDefined(observations[0]).update).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                metadata: { dataRegion: 'eu', team: 'default' },
            })
        );
        expect(expectDefined(observations[1]).update).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                metadata: { dataRegion: 'eu', team: 'ai' },
            })
        );
    });

    it('reports cache and reasoning usage under Langfuse-priced keys', async () => {
        const model = createMockChatModel({
            generate: vi.fn(async () => ({
                ...createGenerateResult('Hello'),
                usage: {
                    inputTokens: 221_000,
                    outputTokens: 5_000,
                    inputTokenDetails: {
                        cacheReadTokens: 200_000,
                        cacheWriteTokens: 20_000,
                    },
                    outputTokenDetails: {
                        reasoningTokens: 2_000,
                    },
                },
            })),
        });
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware(),
        });

        await generate({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Hi' }],
            metadata: { team: 'ai' },
        });

        const observation = expectDefined(observations[0]);

        expect(observation.update).toHaveBeenNthCalledWith(2, {
            usageDetails: {
                input: 1_000,
                output: 5_000,
                input_cache_read: 200_000,
                input_cache_creation: 20_000,
            },
            metadata: {
                reasoningTokens: 2_000,
            },
        });
    });

    it('records discovery calls in generate output', async () => {
        const discoveryCall = {
            id: 'discovery-1',
            names: ['get_weather'],
            query: 'weather forecast',
        };
        const model = createMockChatModel({
            generate: vi.fn(async () => ({
                parts: [
                    { type: 'tool-discovery-call' as const, discoveryCall },
                ],
                content: null,
                reasoning: null,
                toolCalls: [],
                discoveryCalls: [discoveryCall],
                finishReason: 'tool-calls' as const,
                usage: createChatUsage(),
            })),
        });
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware({ recordContent: true }),
        });

        await generate({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'What is the weather?' }],
        });

        const observation = expectDefined(observations[0]);

        expect(observation.update).toHaveBeenNthCalledWith(2, {
            usageDetails: {
                input: 5,
                output: 3,
                input_cache_read: 0,
                input_cache_creation: 0,
            },
            output: {
                parts: [{ type: 'tool-discovery-call', discoveryCall }],
                toolCalls: [],
                discoveryCalls: [discoveryCall],
                finishReason: 'tool-calls',
            },
        });
    });

    it('omits input and output content by default', async () => {
        const model = createMockChatModel();
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware(),
        });

        await generate({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Hi' }],
        });

        const observation = expectDefined(observations[0]);

        expect(observation.update).toHaveBeenNthCalledWith(1, {
            model: 'test-model',
        });
        expect(observation.update).toHaveBeenNthCalledWith(2, {
            usageDetails: {
                input: 5,
                output: 3,
                input_cache_read: 0,
                input_cache_creation: 0,
            },
        });
    });

    it('records available tools and toolChoice when recordContent is enabled', async () => {
        const weatherTool = defineTool({
            name: 'get_weather',
            description: 'Get the weather in a location',
            parameters: z.object({
                location: z.string(),
            }),
        });
        const model = createMockChatModel();
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware({ recordContent: true }),
        });

        await generate({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Weather in Berlin?' }],
            tools: {
                get_weather: weatherTool,
            },
            toolChoice: 'auto',
            metadata: {
                feature: 'weather',
            },
        });

        const observation = expectDefined(observations[0]);

        expect(observation.update).toHaveBeenNthCalledWith(1, {
            model: 'test-model',
            modelParameters: {
                toolChoice: 'auto',
            },
            metadata: {
                feature: 'weather',
                tools: [
                    {
                        type: 'function',
                        name: 'get_weather',
                        description: 'Get the weather in a location',
                        parameters: toJsonSchema(weatherTool.parameters),
                    },
                ],
            },
            input: [{ role: 'user', content: 'Weather in Berlin?' }],
        });
    });

    it('records forced toolChoice as JSON and omits tools when recordContent is disabled', async () => {
        const weatherTool = defineTool({
            name: 'get_weather',
            description: 'Get the weather in a location',
            parameters: z.object({
                location: z.string(),
            }),
        });
        const model = createMockChatModel();
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware(),
        });

        await generate({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Weather in Berlin?' }],
            tools: {
                get_weather: weatherTool,
            },
            toolChoice: { type: 'tool', toolName: 'get_weather' },
            metadata: {
                feature: 'weather',
            },
        });

        const observation = expectDefined(observations[0]);

        expect(observation.update).toHaveBeenNthCalledWith(1, {
            model: 'test-model',
            modelParameters: {
                toolChoice: JSON.stringify({
                    type: 'tool',
                    toolName: 'get_weather',
                }),
            },
            metadata: {
                feature: 'weather',
            },
        });
    });

    it('records discovered tools and keeps middleware metadata', async () => {
        const discovered = {
            name: 'get_forecast',
            description: 'Get the forecast',
            parameters: { type: 'object', properties: {} },
        };
        const wrappedModel = wrapChatModel({
            model: createMockChatModel(),
            middleware: createLangfuseMiddleware({
                recordContent: true,
                metadata: { hosting: 'eu' },
            }),
        });

        await generate({
            model: wrappedModel,
            messages: [
                { role: 'user', content: 'Forecast?' },
                {
                    role: 'assistant',
                    parts: [
                        {
                            type: 'tool-discovery-call',
                            discoveryCall: { id: 'd1', query: 'forecast' },
                        },
                    ],
                },
                {
                    role: 'tool-discovery',
                    discoveryCallId: 'd1',
                    tools: [discovered],
                },
            ],
            toolDiscovery: {},
        });

        const metadata = expectDefined(observations[0]).update.mock.calls[0]?.[0]
            .metadata;
        expect(metadata.hosting).toBe('eu');
        expect(metadata.tools).toContainEqual({
            type: 'function',
            ...discovered,
        });
    });

    it('does not fail the call when a tool schema cannot be converted', async () => {
        const wrappedModel = wrapChatModel({
            model: createMockChatModel(),
            middleware: createLangfuseMiddleware({ recordContent: true }),
        });

        await generate({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Hi' }],
            tools: {
                broken: {
                    name: 'broken',
                    description: 'Has no JSON Schema',
                    parameters: z.object({ at: z.date() }),
                },
            },
        });

        expect(expectDefined(observations[0]).update).toHaveBeenNthCalledWith(
            1,
            {
                model: 'test-model',
                input: [{ role: 'user', content: 'Hi' }],
            }
        );
    });

    it('records object output for generateObject', async () => {
        const schema = z.object({
            answer: z.string(),
        });
        const model = createMockChatModel({
            generateObject: vi.fn(async () => ({
                object: { answer: '42' },
                finishReason: 'stop',
                usage: createChatUsage(),
            })) as ChatModel['generateObject'],
        });
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware({ recordContent: true }),
        });

        await generateObject({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'answer with json' }],
            schema,
            schemaName: 'Answer',
        });

        const observation = expectDefined(observations[0]);

        expect(observation.update).toHaveBeenNthCalledWith(1, {
            model: 'test-model',
            metadata: undefined,
            input: [{ role: 'user', content: 'answer with json' }],
        });
        expect(observation.update).toHaveBeenNthCalledWith(2, {
            usageDetails: {
                input: 5,
                output: 3,
                input_cache_read: 0,
                input_cache_creation: 0,
            },
            output: { answer: '42' },
        });
    });

    it('keeps stream observations open until the stream result resolves', async () => {
        const deferred = createDeferred<GenerateResult>();
        const expected: ChatStream = {
            [Symbol.asyncIterator]() {
                return finishEvents()[Symbol.asyncIterator]();
            },
            result: deferred.promise,
            events: Promise.resolve([]),
        };
        const model = createMockChatModel({
            stream: vi.fn(async () => expected),
        });
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware({ recordContent: true }),
        });

        const chatStream = await stream({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Hi' }],
        });

        const observation = expectDefined(observations[0]);

        expect(startActiveObservationMock).toHaveBeenCalledWith(
            'chat test-model',
            expect.any(Function),
            { asType: 'generation', endOnExit: false }
        );
        expect(observation.end).not.toHaveBeenCalled();

        deferred.resolve(createGenerateResult('Hello'));

        await expect(chatStream.result).resolves.toMatchObject({
            content: 'Hello',
        });
        await Promise.resolve();

        expect(observation.update).toHaveBeenNthCalledWith(2, {
            usageDetails: {
                input: 5,
                output: 3,
                input_cache_read: 0,
                input_cache_creation: 0,
            },
            output: {
                content: 'Hello',
                parts: [{ type: 'text', text: 'Hello' }],
                toolCalls: [],
                discoveryCalls: [],
                finishReason: 'stop',
            },
        });
        expect(observation.end).toHaveBeenCalledTimes(1);
    });

    it('records the completion start at the first output event, not at a block start', async () => {
        // Arrange
        const reasoningStarted = createDeferred<void>();
        async function* events(): AsyncIterable<StreamEvent> {
            yield { type: 'reasoning-start' };
            await reasoningStarted.promise;
            yield { type: 'reasoning-delta', text: 'Thinking' };
            yield { type: 'text-delta', text: 'Hello' };
        }
        const expected: ChatStream = {
            [Symbol.asyncIterator]() {
                return events()[Symbol.asyncIterator]();
            },
            result: createDeferred<GenerateResult>().promise,
            events: Promise.resolve([]),
        };
        const model = createMockChatModel({
            stream: vi.fn(async () => expected),
        });
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware(),
        });

        // Act
        await stream({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Hi' }],
        });
        const observation = expectDefined(observations[0]);
        await vi.waitFor(() => {
            expect(observation.update).toHaveBeenCalledTimes(1);
        });
        const beforeOutput = new Date();
        reasoningStarted.resolve();

        // Assert
        await vi.waitFor(() => {
            expect(observation.update).toHaveBeenCalledTimes(2);
        });
        const completionStartTime = observation.update.mock.calls[1]?.[0]
            ?.completionStartTime as Date;
        expect(completionStartTime).toBeInstanceOf(Date);
        expect(completionStartTime.getTime()).toBeGreaterThanOrEqual(
            beforeOutput.getTime()
        );
        expect(observation.update).toHaveBeenCalledTimes(2);
    });

    it('records the completion start for streamObject deltas', async () => {
        // Arrange
        const schema = z.object({ answer: z.string() });
        async function* events(): AsyncIterable<
            ObjectStreamEvent<typeof schema>
        > {
            yield { type: 'object-delta', text: '{"answer"' };
        }
        const expected: ObjectStream<typeof schema> = {
            [Symbol.asyncIterator]() {
                return events()[Symbol.asyncIterator]();
            },
            result: createDeferred<GenerateObjectResult<typeof schema>>()
                .promise,
            events: Promise.resolve([]),
        };
        const model = createMockChatModel({
            streamObject: vi.fn(
                async () => expected
            ) as ChatModel['streamObject'],
        });
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware(),
        });

        // Act
        await streamObject({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Hi' }],
            schema,
        });

        // Assert
        const observation = expectDefined(observations[0]);
        await vi.waitFor(() => {
            expect(observation.update).toHaveBeenCalledWith({
                completionStartTime: expect.any(Date),
            });
        });
    });

    it('records no completion start when the stream has no output', async () => {
        // Arrange
        const deferred = createDeferred<GenerateResult>();
        const expected: ChatStream = {
            [Symbol.asyncIterator]() {
                return finishEvents()[Symbol.asyncIterator]();
            },
            result: deferred.promise,
            events: Promise.resolve([]),
        };
        const model = createMockChatModel({
            stream: vi.fn(async () => expected),
        });
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware(),
        });

        // Act
        const chatStream = await stream({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Hi' }],
        });
        deferred.resolve(createGenerateResult(''));
        await chatStream.result;
        const observation = expectDefined(observations[0]);
        await vi.waitFor(() => {
            expect(observation.end).toHaveBeenCalledTimes(1);
        });

        // Assert
        for (const [attributes] of observation.update.mock.calls) {
            expect(attributes).not.toHaveProperty('completionStartTime');
        }
    });

    it('records stream errors and ends the observation', async () => {
        const deferred = createDeferred<GenerateResult>();
        const expected: ChatStream = {
            [Symbol.asyncIterator]() {
                return finishEvents()[Symbol.asyncIterator]();
            },
            result: deferred.promise,
            events: Promise.resolve([]),
        };
        const model = createMockChatModel({
            stream: vi.fn(async () => expected),
        });
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware(),
        });

        const chatStream = await stream({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'Hi' }],
        });

        const observation = expectDefined(observations[0]);

        deferred.reject(new Error('stream failed'));

        await expect(chatStream.result).rejects.toThrow('stream failed');
        await Promise.resolve();

        expect(observation.update).toHaveBeenNthCalledWith(2, {
            level: 'ERROR',
            statusMessage: 'stream failed',
        });
        expect(observation.end).toHaveBeenCalledTimes(1);
    });

    it('records generate errors before rethrowing', async () => {
        const model = createMockChatModel({
            generate: vi.fn(async () => {
                throw new Error('generate failed');
            }),
        });
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware(),
        });

        await expect(
            generate({
                model: wrappedModel,
                messages: [{ role: 'user', content: 'Hi' }],
            })
        ).rejects.toThrow('generate failed');

        const observation = expectDefined(observations[0]);

        expect(observation.update).toHaveBeenNthCalledWith(2, {
            level: 'ERROR',
            statusMessage: 'generate failed',
        });
        expect(observation.end).toHaveBeenCalledTimes(1);
    });

    it('keeps streamObject observations open until the result resolves', async () => {
        const schema = z.object({
            city: z.string(),
            temperatureC: z.number(),
        });
        const deferred = createDeferred<GenerateObjectResult<typeof schema>>();
        const objectEvents: ObjectStreamEvent<typeof schema>[] = [
            { type: 'object', object: { city: 'Berlin', temperatureC: 21 } },
            { type: 'finish', finishReason: 'stop', usage: createChatUsage() },
        ];
        const expected: ObjectStream<typeof schema> = {
            async *[Symbol.asyncIterator]() {
                yield* objectEvents;
            },
            result: deferred.promise,
            events: Promise.resolve(objectEvents),
        };
        const model = createMockChatModel({
            streamObject: vi.fn(
                async () => expected
            ) as ChatModel['streamObject'],
        });
        const wrappedModel = wrapChatModel({
            model,
            middleware: createLangfuseMiddleware({ recordContent: true }),
        });

        const objectStream = await streamObject({
            model: wrappedModel,
            messages: [{ role: 'user', content: 'weather in Berlin' }],
            schema,
        });

        const observation = expectDefined(observations[0]);

        expect(observation.end).not.toHaveBeenCalled();

        deferred.resolve({
            object: { city: 'Berlin', temperatureC: 21 },
            finishReason: 'stop',
            usage: createChatUsage(),
        });

        await expect(objectStream.result).resolves.toMatchObject({
            object: { city: 'Berlin', temperatureC: 21 },
        });
        await Promise.resolve();

        expect(observation.update).toHaveBeenCalledWith({
            completionStartTime: expect.any(Date),
        });
        expect(observation.update).toHaveBeenLastCalledWith({
            usageDetails: {
                input: 5,
                output: 3,
                input_cache_read: 0,
                input_cache_creation: 0,
            },
            output: { city: 'Berlin', temperatureC: 21 },
        });
        expect(observation.end).toHaveBeenCalledTimes(1);
    });

    it('records embedding input and usage', async () => {
        const model: EmbeddingModel = {
            provider: 'test',
            modelId: 'embed-model',
            embed: vi.fn(async () => ({
                embeddings: [[0.1, 0.2]],
                usage: {
                    inputTokens: 3,
                },
            })),
        };
        const wrappedModel = wrapEmbeddingModel({
            model,
            middleware: createLangfuseEmbeddingMiddleware({
                recordContent: true,
            }),
        });

        await embed({
            model: wrappedModel,
            input: ['hello', 'world'],
            dimensions: 512,
        });

        const observation = expectDefined(observations[0]);

        expect(startActiveObservationMock).toHaveBeenCalledWith(
            'embeddings embed-model',
            expect.any(Function),
            { asType: 'embedding' }
        );
        expect(observation.update).toHaveBeenNthCalledWith(1, {
            model: 'embed-model',
            modelParameters: {
                dimensions: 512,
            },
            input: ['hello', 'world'],
        });
        expect(observation.update).toHaveBeenNthCalledWith(2, {
            usageDetails: {
                input: 3,
            },
        });
    });

    it('records image prompts and sanitized outputs', async () => {
        const model: ImageModel = {
            provider: 'test',
            modelId: 'image-model',
            generate: vi.fn(async () => ({
                images: [
                    {
                        base64: 'abc',
                    },
                    {
                        url: 'https://example.com/cat.png',
                        revisedPrompt: 'a fluffy cat',
                    },
                ],
            })),
        };
        const wrappedModel = wrapImageModel({
            model,
            middleware: createLangfuseImageMiddleware({ recordContent: true }),
        });

        await generateImage({
            model: wrappedModel,
            prompt: 'a cat',
            n: 2,
            size: '1024x1024',
        });

        const observation = expectDefined(observations[0]);

        expect(startActiveObservationMock).toHaveBeenCalledWith(
            'image_generation image-model',
            expect.any(Function),
            { asType: 'generation' }
        );
        expect(observation.update).toHaveBeenNthCalledWith(1, {
            model: 'image-model',
            modelParameters: {
                n: 2,
                size: '1024x1024',
            },
            input: 'a cat',
        });
        expect(observation.update).toHaveBeenNthCalledWith(2, {
            output: [
                {
                    hasBase64: true,
                },
                {
                    hasBase64: false,
                    url: 'https://example.com/cat.png',
                    revisedPrompt: 'a fluffy cat',
                },
            ],
        });
    });
});
