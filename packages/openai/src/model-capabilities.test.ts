import { describe, expect, it } from 'vitest';
import type { ReasoningEffort } from '@core-ai/core-ai';

import {
    getOpenAIModelCapabilities,
    normalizeModelId,
    toOpenAIChatCompletionsCapabilities,
    toOpenAIResponsesCapabilities,
    toOpenAIReasoningEffort,
} from './model-capabilities.ts';

describe('normalizeModelId', () => {
    it('should strip date suffixes', () => {
        expect(normalizeModelId('gpt-5.2-20260215')).toBe('gpt-5.2');
    });

    it('should strip dashed date suffixes', () => {
        expect(normalizeModelId('gpt-5.5-2026-04-23')).toBe('gpt-5.5');
    });

    it('should preserve model IDs without date suffix', () => {
        expect(normalizeModelId('o4-mini')).toBe('o4-mini');
    });
});

describe('getOpenAIModelCapabilities', () => {
    it.each([
        'gpt-5.6-luna',
        'gpt-4.1-mini',
        'gpt-4o-audio-preview',
        'unknown',
    ])('should accept system messages anywhere for %s', (modelId) => {
        expect(
            getOpenAIModelCapabilities(modelId).messages.systemPlacement
        ).toBe('anywhere');
    });

    it.each([
        'gpt-6.2-astra',
        'gpt-6.2-astra-healthcare',
        'gpt-6.2-sol',
        'gpt-6.2-sol-healthcare',
        'gpt-6.1-sol',
        'gpt-6.1-sol-healthcare',
        'gpt-6.1-terra',
        'gpt-6.1-terra-healthcare',
        'gpt-6-astra',
        'gpt-6-astra-healthcare',
    ])(
        'should return always-on max-range capabilities without Chat Completions tools for %s',
        (modelId) => {
            const capabilities = getOpenAIModelCapabilities(modelId);
            expect(capabilities.reasoning.mode).toBe('always-on');
            expect(capabilities.reasoning.supportedEfforts).toEqual([
                'low',
                'medium',
                'high',
                'max',
            ]);
            expect(capabilities.reasoning.restrictsSamplingParams).toBe(true);
            expect(capabilities.chatCompletions.functionCalling).toBe(
                'unsupported'
            );
            expect(capabilities.nativeMaxEffort).toBe(true);
            expect(capabilities.chatCompletions.maxTokensParameter).toBe(
                'max_completion_tokens'
            );
            expect(capabilities.modalities.input).toEqual([
                'text',
                'image',
                'file',
            ]);
        }
    );

    it.each(['gpt-6.3-astra', 'gpt-6.3-astra-healthcare'])(
        'should return always-on capabilities with Responses audio for %s',
        (modelId) => {
            const capabilities = getOpenAIModelCapabilities(modelId);
            expect(capabilities.reasoning.mode).toBe('always-on');
            expect(capabilities.reasoning.supportedEfforts).toEqual([
                'low',
                'medium',
                'high',
                'max',
            ]);
            expect(capabilities.reasoning.restrictsSamplingParams).toBe(true);
            expect(capabilities.chatCompletions.functionCalling).toBe(
                'unsupported'
            );
            expect(capabilities.nativeMaxEffort).toBe(true);
            expect(capabilities.responsesAudioInput).toBe(true);
            expect(capabilities.tools.toolDiscovery).toBe('native');
            expect(capabilities.modalities.input).toEqual([
                'text',
                'image',
                'file',
                'audio',
            ]);
            expect(capabilities.modalities.output).toEqual(['text']);
            expect(
                toOpenAIResponsesCapabilities(capabilities).modalities.input
            ).toEqual(['text', 'image', 'file', 'audio']);
            expect(
                toOpenAIChatCompletionsCapabilities(capabilities).modalities
                    .input
            ).toEqual(['text', 'image', 'file']);
            expect(
                toOpenAIChatCompletionsCapabilities(capabilities).tools
                    .toolDiscovery
            ).toBe('emulated');
        }
    );

    it('should return text-only always-on capabilities for gpt-6.2-cyber', () => {
        const capabilities = getOpenAIModelCapabilities('gpt-6.2-cyber');
        expect(capabilities.reasoning).toEqual({
            mode: 'always-on',
            supportedEfforts: ['low', 'medium', 'high', 'max'],
            restrictsSamplingParams: true,
            supportedToolChoices: ['auto', 'none', 'required', 'tool'],
        });
        expect(capabilities.nativeMaxEffort).toBe(true);
        expect(capabilities.modalities).toEqual({
            input: ['text'],
            output: ['text'],
        });
        expect(capabilities.tools.toolDiscovery).toBe('emulated');
        expect(capabilities.chatCompletions.functionCalling).toBe(
            'unsupported'
        );
        expect(getOpenAIModelCapabilities('gpt-6.2-cyber-20261221')).toEqual(
            capabilities
        );
    });

    it.each(['gpt-6-sol', 'gpt-6-luna', 'gpt-6-luna-healthcare'])(
        'should return always-on capabilities with supported Chat Completions tools for %s',
        (modelId) => {
            const capabilities = getOpenAIModelCapabilities(modelId);
            expect(capabilities.reasoning.mode).toBe('always-on');
            expect(capabilities.reasoning.supportedEfforts).toEqual([
                'low',
                'medium',
                'high',
                'max',
            ]);
            expect(capabilities.reasoning.restrictsSamplingParams).toBe(true);
            expect(capabilities.chatCompletions.functionCalling).toBe(
                'supported'
            );
            expect(capabilities.nativeMaxEffort).toBe(true);
        }
    );

    it('should return max-range capabilities for gpt-5.6-sol', () => {
        const capabilities = getOpenAIModelCapabilities('gpt-5.6-sol');
        expect(capabilities.reasoning.mode).toBe('optional');
        expect(capabilities.reasoning.supportedEfforts).toEqual([
            'low',
            'medium',
            'high',
            'max',
        ]);
        expect(capabilities.reasoning.restrictsSamplingParams).toBe(true);
        expect(capabilities.chatCompletions.functionCalling).toBe('supported');
        expect(capabilities.nativeMaxEffort).toBe(false);
    });

    it('should return high-range capabilities for gpt-5.6-terra', () => {
        const capabilities = getOpenAIModelCapabilities('gpt-5.6-terra');
        expect(capabilities.reasoning.supportedEfforts).toEqual([
            'low',
            'medium',
            'high',
        ]);
        expect(capabilities.reasoning.restrictsSamplingParams).toBe(true);
    });

    it('should return minimal-range capabilities for gpt-5.6-luna', () => {
        const capabilities = getOpenAIModelCapabilities('gpt-5.6-luna');
        expect(capabilities.reasoning.supportedEfforts).toEqual([
            'minimal',
            'low',
            'medium',
            'high',
        ]);
        expect(capabilities.reasoning.restrictsSamplingParams).toBe(true);
    });

    it.each([
        'gpt-5.5',
        'gpt-5.4',
        'gpt-5.4-mini',
        'gpt-5.4-nano',
        'gpt-5.3-codex',
        'gpt-5.2',
        'gpt-5.1-codex',
        'gpt-5.1-codex-max',
        'gpt-5.1-codex-mini',
        'gpt-5-codex',
    ])('should return max-range capabilities for %s', (modelId) => {
        const capabilities = getOpenAIModelCapabilities(modelId);
        expect(capabilities.reasoning.supportedEfforts).toEqual([
            'low',
            'medium',
            'high',
            'max',
        ]);
        expect(capabilities.reasoning.restrictsSamplingParams).toBe(true);
    });

    it.each(['gpt-5.5-pro', 'gpt-5.4-pro'])(
        'should return pro capabilities for %s',
        (modelId) => {
            const capabilities = getOpenAIModelCapabilities(modelId);
            expect(capabilities.reasoning.supportedEfforts).toEqual([
                'medium',
                'high',
                'max',
            ]);
            expect(capabilities.reasoning.restrictsSamplingParams).toBe(true);
        }
    );

    it('should return high-only capabilities for GPT-5 Pro', () => {
        const capabilities = getOpenAIModelCapabilities('gpt-5-pro');
        expect(capabilities.reasoning.supportedEfforts).toEqual(['high']);
        expect(capabilities.reasoning.restrictsSamplingParams).toBe(true);
    });

    it('should return o-series capabilities for o3-pro', () => {
        const capabilities = getOpenAIModelCapabilities('o3-pro');
        expect(capabilities.reasoning.supportedEfforts).toEqual([
            'low',
            'medium',
            'high',
            'max',
        ]);
        expect(capabilities.reasoning.supportedEfforts).toContain('max');
        expect(capabilities.reasoning.restrictsSamplingParams).toBe(false);
    });

    it('should return unsupported capabilities for o1-mini', () => {
        const capabilities = getOpenAIModelCapabilities('o1-mini');
        expect(capabilities.reasoning.mode).toBe('unsupported');
        expect(capabilities.reasoning.supportedEfforts).toEqual([]);
    });

    it.each([
        'gpt-4.1',
        'gpt-4.1-mini',
        'gpt-4.1-nano',
        'gpt-4o',
        'gpt-4o-mini',
        'gpt-4-turbo',
        'gpt-3.5-turbo',
    ])('should return non-reasoning capabilities for %s', (modelId) => {
        const capabilities = getOpenAIModelCapabilities(modelId);

        expect(capabilities.reasoning.mode).toBe('unsupported');
        expect(capabilities.reasoning.supportedEfforts).toEqual([]);
        expect(capabilities.chatCompletions.maxTokensParameter).toBe(
            'max_tokens'
        );
    });

    it('should resolve dated model IDs to the same capabilities', () => {
        expect(getOpenAIModelCapabilities('gpt-5.2-20260215')).toEqual(
            getOpenAIModelCapabilities('gpt-5.2')
        );
        expect(getOpenAIModelCapabilities('gpt-5.5-2026-04-23')).toEqual(
            getOpenAIModelCapabilities('gpt-5.5')
        );
        expect(getOpenAIModelCapabilities('gpt-6.2-astra-20261117')).toEqual(
            getOpenAIModelCapabilities('gpt-6.2-astra')
        );
        expect(getOpenAIModelCapabilities('gpt-6.2-sol-20261117')).toEqual(
            getOpenAIModelCapabilities('gpt-6.2-sol')
        );
        expect(getOpenAIModelCapabilities('gpt-6.1-sol-20260929')).toEqual(
            getOpenAIModelCapabilities('gpt-6.1-sol')
        );
        expect(
            getOpenAIModelCapabilities('gpt-6.2-sol-healthcare-20261124')
        ).toEqual(getOpenAIModelCapabilities('gpt-6.2-sol-healthcare'));
        expect(
            getOpenAIModelCapabilities('gpt-6.1-sol-healthcare-20261124')
        ).toEqual(getOpenAIModelCapabilities('gpt-6.1-sol-healthcare'));
        expect(getOpenAIModelCapabilities('gpt-6.1-terra-20261027')).toEqual(
            getOpenAIModelCapabilities('gpt-6.1-terra')
        );
        expect(getOpenAIModelCapabilities('gpt-6-sol-20260922')).toEqual(
            getOpenAIModelCapabilities('gpt-6-sol')
        );
        expect(getOpenAIModelCapabilities('gpt-6-astra-2026-09-08')).toEqual(
            getOpenAIModelCapabilities('gpt-6-astra')
        );
        expect(
            getOpenAIModelCapabilities('gpt-6.2-astra-healthcare-20261124')
        ).toEqual(getOpenAIModelCapabilities('gpt-6.2-astra-healthcare'));
        expect(
            getOpenAIModelCapabilities('gpt-6-astra-healthcare-20261124')
        ).toEqual(getOpenAIModelCapabilities('gpt-6-astra-healthcare'));
        expect(
            getOpenAIModelCapabilities('gpt-6.3-astra-healthcare-20261211')
        ).toEqual(getOpenAIModelCapabilities('gpt-6.3-astra-healthcare'));
        expect(
            getOpenAIModelCapabilities('gpt-6.1-terra-healthcare-20261211')
        ).toEqual(getOpenAIModelCapabilities('gpt-6.1-terra-healthcare'));
        expect(
            getOpenAIModelCapabilities('gpt-6-luna-healthcare-20261211')
        ).toEqual(getOpenAIModelCapabilities('gpt-6-luna-healthcare'));
    });

    it('should apply defaults for unknown models', () => {
        const capabilities = getOpenAIModelCapabilities('custom-model');

        expect(capabilities.reasoning.supportedEfforts).toEqual([
            'low',
            'medium',
            'high',
        ]);
        expect(capabilities.chatCompletions.maxTokensParameter).toBe(
            'max_tokens'
        );
        expect(capabilities.tools.strictSchemas).toEqual({ supported: true });
    });

    it.each(['custom-model', 'ft:custom-base:acme::abc123'])(
        'should optimistically advertise strict tool schemas for unknown model %s',
        (modelId) => {
            expect(
                getOpenAIModelCapabilities(modelId).tools.strictSchemas
            ).toEqual({ supported: true });
        }
    );

    it('should resolve fine-tuned models through their base model', () => {
        const fineTunedLegacy = getOpenAIModelCapabilities(
            'ft:gpt-3.5-turbo:acme::abc123'
        );
        expect(fineTunedLegacy.tools.strictSchemas).toEqual({
            supported: false,
        });
        expect(fineTunedLegacy.modalities.input).toEqual(['text']);

        const fineTunedCurrent = getOpenAIModelCapabilities(
            'ft:gpt-4o-2024-08-06:acme::abc123'
        );
        expect(fineTunedCurrent.tools.strictSchemas).toEqual({
            supported: true,
        });
        expect(fineTunedCurrent.chatCompletions.maxTokensParameter).toBe(
            'max_tokens'
        );
    });

    it.each(['gpt-5-mini', 'o3', 'o1-mini', 'gpt-4.1', 'gpt-4o'])(
        'should advertise strict tool schemas for %s',
        (modelId) => {
            expect(
                getOpenAIModelCapabilities(modelId).tools.strictSchemas
            ).toEqual({ supported: true });
        }
    );

    it.each([
        'gpt-4o-2024-05-13',
        'gpt-4-turbo',
        'gpt-4-turbo-2024-04-09',
        'gpt-3.5-turbo',
    ])(
        'should reject strict tool schemas for pre-Structured-Outputs model %s through both APIs',
        (modelId) => {
            const capabilities = getOpenAIModelCapabilities(modelId);
            expect(capabilities.tools.strictSchemas).toEqual({
                supported: false,
            });
            expect(
                toOpenAIResponsesCapabilities(capabilities).tools.strictSchemas
            ).toEqual({ supported: false });
        }
    );

    it.each(['gpt-audio', 'gpt-4o-audio-preview'])(
        'should reject strict tool schemas for audio model %s',
        (modelId) => {
            expect(
                getOpenAIModelCapabilities(modelId).tools.strictSchemas
            ).toEqual({ supported: false });
        }
    );

    it.each(['gpt-5-mini', 'o3', 'o1-mini'])(
        'should require max_completion_tokens for known model %s',
        (modelId) => {
            const capabilities = getOpenAIModelCapabilities(modelId);

            expect(capabilities.chatCompletions.maxTokensParameter).toBe(
                'max_completion_tokens'
            );
        }
    );

    it.each(['gpt-5.6-sol', 'gpt-4o', 'o3', 'o1'])(
        'should report multimodal input as supported for %s',
        (modelId) => {
            expect(
                getOpenAIModelCapabilities(modelId).modalities.input
            ).toEqual(['text', 'image', 'file']);
            expect(
                getOpenAIModelCapabilities(modelId).modalities.output
            ).toEqual(['text']);
        }
    );

    it.each(['gpt-3.5-turbo', 'o1-mini', 'o3-mini'])(
        'should report text-only input for %s',
        (modelId) => {
            expect(
                getOpenAIModelCapabilities(modelId).modalities.input
            ).toEqual(['text']);
        }
    );

    it.each([
        'gpt-audio-1.5',
        'gpt-audio',
        'gpt-audio-mini',
        'gpt-4o-audio-preview',
        'gpt-4o-mini-audio-preview',
    ])('should report text and audio input for %s', (modelId) => {
        const modalities = getOpenAIModelCapabilities(modelId).modalities;
        expect(modalities.input).toEqual(['text', 'audio']);
        expect(modalities.output).toEqual(['text']);
    });

    it('should treat unknown models as multimodal capable', () => {
        expect(
            getOpenAIModelCapabilities('custom-model').modalities.input
        ).toEqual(['text', 'image', 'file']);
    });

    it('should preserve the Chat Completions parameter for dated model IDs', () => {
        const capabilities = getOpenAIModelCapabilities('gpt-5.5-2026-04-23');

        expect(capabilities.chatCompletions.maxTokensParameter).toBe(
            'max_completion_tokens'
        );
    });
});

describe('toOpenAIReasoningEffort', () => {
    function toEffortForModel(effort: ReasoningEffort, modelId: string) {
        return toOpenAIReasoningEffort(
            effort,
            modelId,
            getOpenAIModelCapabilities(modelId)
        );
    }

    it('should map max to xhigh', () => {
        expect(toEffortForModel('max', 'gpt-5.6-sol')).toBe('xhigh');
        expect(toEffortForModel('max', 'unknown-model')).toBe('xhigh');
    });

    it('should map max to max for GPT-6 models', () => {
        expect(toEffortForModel('max', 'gpt-6-astra')).toBe('max');
        expect(toEffortForModel('max', 'gpt-6.1-sol-20260929')).toBe('max');
        expect(toEffortForModel('max', 'ft:gpt-6.1-sol:acme::abc123')).toBe(
            'max'
        );
        expect(toEffortForModel('max', 'gpt-6.1-terra')).toBe('max');
        expect(toEffortForModel('max', 'gpt-6.1-terra-healthcare')).toBe('max');
        expect(toEffortForModel('max', 'gpt-6.3-astra')).toBe('max');
        expect(toEffortForModel('max', 'gpt-6.3-astra-healthcare')).toBe('max');
        expect(toEffortForModel('max', 'gpt-6.2-astra')).toBe('max');
        expect(toEffortForModel('max', 'gpt-6.2-astra-healthcare')).toBe('max');
        expect(toEffortForModel('max', 'gpt-6-astra-healthcare')).toBe('max');
        expect(toEffortForModel('max', 'gpt-6.2-sol')).toBe('max');
        expect(toEffortForModel('max', 'gpt-6.2-sol-healthcare')).toBe('max');
        expect(toEffortForModel('max', 'gpt-6.1-sol-healthcare')).toBe('max');
        expect(toEffortForModel('max', 'gpt-6-sol-20260922')).toBe('max');
        expect(toEffortForModel('max', 'ft:gpt-6-luna:acme::abc123')).toBe(
            'max'
        );
        expect(toEffortForModel('max', 'gpt-6-luna-healthcare')).toBe('max');
        expect(toEffortForModel('high', 'gpt-6-luna')).toBe('high');
    });

    it('should honour nativeMaxEffort on caller-provided capabilities', () => {
        const capabilities = getOpenAIModelCapabilities('unknown-model');

        expect(
            toOpenAIReasoningEffort('max', 'unknown-model', {
                ...capabilities,
                nativeMaxEffort: true,
            })
        ).toBe('max');
        expect(
            toOpenAIReasoningEffort('max', 'unknown-model', {
                reasoning: capabilities.reasoning,
                modalities: capabilities.modalities,
                tools: capabilities.tools,
                messages: capabilities.messages,
            })
        ).toBe('xhigh');
    });

    it('should fall back to the built-in registry when the flag is unset', () => {
        const { nativeMaxEffort: _, ...gpt6Capabilities } =
            getOpenAIModelCapabilities('gpt-6-sol');

        expect(
            toOpenAIReasoningEffort('max', 'gpt-6-sol', gpt6Capabilities)
        ).toBe('max');
        expect(
            toOpenAIReasoningEffort('max', 'gpt-6-sol', {
                ...gpt6Capabilities,
                nativeMaxEffort: false,
            })
        ).toBe('xhigh');
    });
});
