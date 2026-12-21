import { describe, expect, it } from 'vitest';
import {
    getGoogleModelCapabilities,
    normalizeModelId,
    toGoogleThinkingBudget,
    toGoogleThinkingLevel,
} from './model-capabilities.ts';

describe('normalizeModelId', () => {
    it('should strip date suffixes', () => {
        expect(normalizeModelId('gemini-2.5-pro-20260215')).toBe(
            'gemini-2.5-pro'
        );
    });
});

describe('getGoogleModelCapabilities', () => {
    it.each([
        'gemini-4-carbon',
        'gemini-4-hydrogen',
        'gemini-4-neon',
        'gemini-4-neon-cyber-permissive',
        'gemini-helium',
        'gemini-4-argon',
        'gemini-3.1-pro-preview',
        'gemini-2.5-flash',
        'unknown',
    ])('should accept only leading system messages for %s', (modelId) => {
        expect(
            getGoogleModelCapabilities(modelId).messages.systemPlacement
        ).toBe('leading');
    });

    it('should resolve known model capabilities', () => {
        const capabilities = getGoogleModelCapabilities(
            'gemini-3.1-pro-preview'
        );
        expect(capabilities.reasoning.mode).toBe('always-on');
        expect(capabilities.reasoning.supportedEfforts).toEqual([
            'low',
            'medium',
            'high',
        ]);
        expect(capabilities.reasoning.restrictsSamplingParams).toBe(false);
        expect(capabilities.reasoning.thinkingParam).toBe('thinkingLevel');
    });

    it.each([
        ['gemini-3.6-flash', ['minimal', 'low', 'medium', 'high']],
        ['gemini-3.5-flash', ['minimal', 'low', 'medium', 'high']],
        ['gemini-3.5-flash-lite', ['minimal', 'low', 'medium', 'high']],
        ['gemini-3.1-flash-lite', ['minimal', 'low', 'medium', 'high']],
        ['gemini-4-carbon', ['low', 'medium', 'high']],
        ['gemini-4-hydrogen', ['low', 'medium', 'high', 'max']],
        ['gemini-4-neon', ['low', 'medium', 'high', 'max']],
        ['gemini-4-neon-cyber-permissive', ['low', 'medium', 'high', 'max']],
        ['gemini-helium', ['minimal', 'low', 'medium', 'high', 'max']],
        ['gemini-4-argon', ['low', 'medium', 'high']],
        ['gemini-3.8-flash', ['low', 'medium', 'high']],
        ['gemini-3.7-flash', ['low', 'medium', 'high']],
        ['gemini-3-flash-preview', ['minimal', 'low', 'medium', 'high']],
        ['gemini-3.1-pro-preview', ['low', 'medium', 'high']],
    ])(
        'should report the thinking levels of %s as efforts',
        (modelId, efforts) => {
            expect(
                getGoogleModelCapabilities(modelId).reasoning.supportedEfforts
            ).toEqual(efforts);
        }
    );

    it('should keep unknown models on optional thinking with every effort', () => {
        const capabilities = getGoogleModelCapabilities('gemini-custom');
        expect(capabilities.reasoning.mode).toBe('optional');
        expect(capabilities.reasoning.supportedEfforts).toEqual([
            'minimal',
            'low',
            'medium',
            'high',
            'max',
        ]);
    });

    it.each([
        'gemini-3.8-flash',
        'gemini-3.7-flash',
        'gemini-3.6-flash',
        'gemini-3.5-flash',
        'gemini-3.5-flash-lite',
        'gemini-3.1-pro-preview',
        'gemini-3.1-flash-lite',
        'gemini-3-flash-preview',
    ])('should resolve thinking-level capabilities for %s', (modelId) => {
        const capabilities = getGoogleModelCapabilities(modelId);
        expect(capabilities.reasoning.thinkingParam).toBe('thinkingLevel');
        expect(capabilities.reasoning.mode).toBe('always-on');
        expect(capabilities.reasoning.restrictsSamplingParams).toBe(false);
    });

    it('should resolve required thinking-budget capabilities for gemini-2.5-pro', () => {
        const capabilities = getGoogleModelCapabilities('gemini-2.5-pro');
        expect(capabilities.reasoning.thinkingParam).toBe('thinkingBudget');
        expect(capabilities.reasoning.mode).toBe('always-on');
        expect(capabilities.reasoning.restrictsSamplingParams).toBe(false);
    });

    it.each([
        'gemini-3.5-flash',
        'gemini-4-carbon',
        'gemini-4-argon',
        'gemini-4-hydrogen',
        'gemini-4-neon',
        'gemini-4-neon-cyber-permissive',
        'gemini-helium',
    ])('should resolve a dated %s id to the same capabilities', (modelId) => {
        expect(getGoogleModelCapabilities(`${modelId}-20261013`)).toEqual(
            getGoogleModelCapabilities(modelId)
        );
    });

    it.each([
        'gemini-4-carbon',
        'gemini-4-argon',
        'gemini-4-hydrogen',
        'gemini-4-neon',
        'gemini-4-neon-cyber-permissive',
        'gemini-helium',
    ])('should report that %s restricts sampling parameters', (modelId) => {
        const capabilities = getGoogleModelCapabilities(modelId);
        expect(capabilities.reasoning.restrictsSamplingParams).toBe(true);
        expect(capabilities.reasoning.thinkingParam).toBe('thinkingLevel');
        expect(capabilities.reasoning.mode).toBe('always-on');
    });

    it.each([
        'gemini-4-carbon',
        'gemini-4-hydrogen',
        'gemini-4-neon',
        'gemini-4-neon-cyber-permissive',
        'gemini-helium',
        'gemini-4-argon',
        'gemini-3.5-flash',
        'gemini-2.5-pro',
        'gemini-custom',
    ])('should report multimodal input as supported for %s', (modelId) => {
        expect(getGoogleModelCapabilities(modelId).modalities.input).toEqual([
            'text',
            'image',
            'file',
            'audio',
        ]);
        expect(getGoogleModelCapabilities(modelId).modalities.output).toEqual([
            'text',
        ]);
    });

    it.each([
        'gemini-4-carbon',
        'gemini-4-hydrogen',
        'gemini-4-neon',
        'gemini-4-neon-cyber-permissive',
        'gemini-helium',
        'gemini-4-argon',
        'gemini-3.1-pro-preview',
        'gemini-3.1-flash-lite',
        'gemini-3-flash-preview',
        'gemini-2.5-pro',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-custom',
    ])('should report strict tool schemas as unsupported for %s', (modelId) => {
        expect(getGoogleModelCapabilities(modelId).tools.strictSchemas).toEqual(
            {
                supported: false,
            }
        );
    });

    it('should return defaults for unknown models', () => {
        const capabilities = getGoogleModelCapabilities('gemini-custom');
        expect(capabilities.reasoning.thinkingParam).toBe('thinkingBudget');
        expect(capabilities.reasoning.mode).toBe('optional');
        expect(capabilities.reasoning.restrictsSamplingParams).toBe(false);
    });
});

describe('reasoning mapping', () => {
    it.each([
        ['gemini-3.5-flash', 'minimal', 'MINIMAL'],
        ['gemini-3.5-flash', 'low', 'LOW'],
        ['gemini-3.5-flash', 'medium', 'MEDIUM'],
        ['gemini-3.5-flash', 'high', 'HIGH'],
        ['gemini-3.5-flash', 'max', 'HIGH'],
        ['gemini-4-carbon', 'minimal', 'LOW'],
        ['gemini-4-carbon', 'low', 'LOW'],
        ['gemini-4-carbon', 'medium', 'MEDIUM'],
        ['gemini-4-carbon', 'high', 'HIGH'],
        ['gemini-4-carbon', 'max', 'HIGH'],
        ['gemini-4-argon', 'minimal', 'LOW'],
        ['gemini-4-argon', 'low', 'LOW'],
        ['gemini-4-argon', 'medium', 'MEDIUM'],
        ['gemini-4-argon', 'high', 'HIGH'],
        ['gemini-4-argon', 'max', 'HIGH'],
        ['gemini-4-hydrogen', 'minimal', 'LOW'],
        ['gemini-4-hydrogen', 'low', 'LOW'],
        ['gemini-4-hydrogen', 'medium', 'MEDIUM'],
        ['gemini-4-hydrogen', 'high', 'HIGH'],
        ['gemini-4-hydrogen', 'max', 'XHIGH'],
        ['gemini-4-neon', 'minimal', 'LOW'],
        ['gemini-4-neon', 'low', 'LOW'],
        ['gemini-4-neon', 'medium', 'MEDIUM'],
        ['gemini-4-neon', 'high', 'HIGH'],
        ['gemini-4-neon', 'max', 'XHIGH'],
        ['gemini-4-neon-cyber-permissive', 'minimal', 'LOW'],
        ['gemini-4-neon-cyber-permissive', 'low', 'LOW'],
        ['gemini-4-neon-cyber-permissive', 'medium', 'MEDIUM'],
        ['gemini-4-neon-cyber-permissive', 'high', 'HIGH'],
        ['gemini-4-neon-cyber-permissive', 'max', 'XHIGH'],
        ['gemini-helium', 'minimal', 'MINIMAL'],
        ['gemini-helium', 'low', 'LOW'],
        ['gemini-helium', 'medium', 'MEDIUM'],
        ['gemini-helium', 'high', 'HIGH'],
        ['gemini-helium', 'max', 'XHIGH'],
        ['gemini-3.8-flash', 'minimal', 'LOW'],
        ['gemini-3.8-flash', 'medium', 'MEDIUM'],
        ['gemini-3.8-flash', 'max', 'HIGH'],
        ['gemini-3-flash-preview', 'minimal', 'MINIMAL'],
        ['gemini-3.1-pro-preview', 'minimal', 'LOW'],
        ['gemini-3.1-pro-preview', 'max', 'HIGH'],
    ] as const)(
        'should map %s effort %s to thinking level %s',
        (modelId, effort, level) => {
            expect(
                toGoogleThinkingLevel(
                    effort,
                    getGoogleModelCapabilities(modelId).reasoning
                        .supportedEfforts
                )
            ).toBe(level);
        }
    );

    it.each([
        ['gemini-2.5-pro', 24_576, 32_768],
        ['gemini-2.5-flash', 18_432, 24_576],
        ['gemini-2.5-flash-lite', 18_432, 24_576],
        ['gemini-custom', 24_576, 32_768],
    ])(
        'should derive high and max budgets from the range of %s',
        (modelId, high, max) => {
            const range =
                getGoogleModelCapabilities(modelId).reasoning
                    .thinkingBudgetRange;
            expect(toGoogleThinkingBudget('minimal', range)).toBe(1024);
            expect(toGoogleThinkingBudget('low', range)).toBe(4096);
            expect(toGoogleThinkingBudget('medium', range)).toBe(16384);
            expect(toGoogleThinkingBudget('high', range)).toBe(high);
            expect(toGoogleThinkingBudget('max', range)).toBe(max);
        }
    );
});

describe('output ceilings', () => {
    it.each([
        'gemini-4-carbon',
        'gemini-4-hydrogen',
        'gemini-4-neon',
        'gemini-4-neon-cyber-permissive',
        'gemini-helium',
        'gemini-4-argon',
        'gemini-3.8-flash',
        'gemini-3.5-flash-lite',
        'gemini-3.1-pro-preview',
        'gemini-3-flash-preview',
        'gemini-2.5-pro',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
    ])('should report a 65,536 output ceiling for %s', (modelId) => {
        expect(getGoogleModelCapabilities(modelId).output).toEqual({
            maxTokens: 65_536,
        });
    });

    it('should leave the ceiling unknown for unrecognized models', () => {
        expect(getGoogleModelCapabilities('gemini-custom').output).toBe(
            undefined
        );
    });
});
