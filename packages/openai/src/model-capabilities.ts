import {
    getRegisteredModelCapabilities,
    MULTIMODAL_INPUT_MODALITIES,
    SUPPORTED_TOOL_SCHEMA_STRICTNESS,
    stripModelDateSuffix,
    TEXT_ONLY_MODALITIES,
    UNSUPPORTED_TOOL_SCHEMA_STRICTNESS,
    UNKNOWN_MODEL,
    type ModelCapabilities,
    type ModelCapabilitiesRegistry,
    type ReasoningEffort,
} from '@core-ai/core-ai';

/**
 * Chat Completions function-calling support for a model.
 *
 * `unsupported` models accept tools on the Responses API only.
 */
export type OpenAIChatCompletionsFunctionCalling = 'supported' | 'unsupported';

export type OpenAIChatCompletionsCapabilities = {
    maxTokensParameter: 'max_tokens' | 'max_completion_tokens';
    functionCalling: OpenAIChatCompletionsFunctionCalling;
};

/**
 * Capabilities the OpenAI provider factory accepts per model, e.g. through
 * `createOpenAIProvider(..., { modelCapabilities })` for OpenAI-compatible
 * endpoints.
 */
export type OpenAICompatibleModelCapabilities = ModelCapabilities & {
    /**
     * When true, core `max` is sent as `max`; when false, as `xhigh` (the top
     * effort on earlier OpenAI reasoning models). When omitted, known OpenAI
     * model IDs keep their built-in mapping and other models get `xhigh`.
     */
    nativeMaxEffort?: boolean;
    /**
     * When true, audio input stays on the Responses API and is omitted from
     * Chat Completions. When false or omitted, audio stays on Chat Completions
     * and is omitted from Responses.
     */
    responsesAudioInput?: boolean;
};

export type OpenAIModelCapabilities = OpenAICompatibleModelCapabilities & {
    chatCompletions: OpenAIChatCompletionsCapabilities;
    nativeMaxEffort: boolean;
    responsesAudioInput: boolean;
};

const STANDARD_EFFORTS = [
    'low',
    'medium',
    'high',
] as const satisfies readonly ReasoningEffort[];
const MAX_EFFORTS = [
    'low',
    'medium',
    'high',
    'max',
] as const satisfies readonly ReasoningEffort[];
const MINIMAL_EFFORTS = [
    'minimal',
    'low',
    'medium',
    'high',
] as const satisfies readonly ReasoningEffort[];
const PRO_EFFORTS = [
    'medium',
    'high',
    'max',
] as const satisfies readonly ReasoningEffort[];
const HIGH_EFFORT = ['high'] as const satisfies readonly ReasoningEffort[];

const OPENAI_AUDIO_INPUT_MODALITIES = {
    input: ['text', 'audio'],
    output: ['text'],
} as const satisfies ModelCapabilities['modalities'];

const GPT_6_3_ASTRA_MODALITIES = {
    input: ['text', 'image', 'file', 'audio'],
    output: ['text'],
} as const satisfies ModelCapabilities['modalities'];

type CapabilitiesConfig = {
    supportedEfforts: readonly ReasoningEffort[];
    restrictsSamplingParams: boolean;
    maxTokensParameter?: OpenAIChatCompletionsCapabilities['maxTokensParameter'];
    modalities?: ModelCapabilities['modalities'];
    strictToolSchemas?: ModelCapabilities['tools']['strictSchemas'];
    reasoningMode?: 'optional' | 'always-on';
    functionCalling?: OpenAIChatCompletionsFunctionCalling;
    nativeMaxEffort?: boolean;
    responsesAudioInput?: boolean;
};

function createCapabilities({
    supportedEfforts,
    restrictsSamplingParams,
    maxTokensParameter = 'max_completion_tokens',
    modalities = MULTIMODAL_INPUT_MODALITIES,
    strictToolSchemas = SUPPORTED_TOOL_SCHEMA_STRICTNESS,
    reasoningMode = 'optional',
    functionCalling = 'supported',
    nativeMaxEffort = false,
    responsesAudioInput = false,
}: CapabilitiesConfig): OpenAIModelCapabilities {
    return {
        reasoning: {
            mode: reasoningMode,
            supportedEfforts,
            restrictsSamplingParams,
            supportedToolChoices: ['auto', 'none', 'required', 'tool'],
        },
        modalities,
        tools: {
            strictSchemas: strictToolSchemas,
            toolDiscovery: 'emulated',
        },
        messages: { systemPlacement: 'anywhere' },
        chatCompletions: {
            maxTokensParameter,
            functionCalling,
        },
        nativeMaxEffort,
        responsesAudioInput,
    };
}

/**
 * Client-executed `tool_search` with deferred tools, available on the
 * Responses API from GPT-5.4 on. Chat Completions always emulates (see
 * {@link toOpenAIChatCompletionsCapabilities}).
 */
function withNativeToolDiscovery(
    capabilities: OpenAIModelCapabilities
): OpenAIModelCapabilities {
    return {
        ...capabilities,
        tools: { ...capabilities.tools, toolDiscovery: 'native' },
    };
}

const DEFAULT_CAPABILITIES = createCapabilities({
    supportedEfforts: STANDARD_EFFORTS,
    restrictsSamplingParams: false,
});
// Unknown model ids (brand-new releases, fine-tunes of unregistered bases)
// keep strict schemas supported: strict is per-tool opt-in, so an explicit
// `strict: true` is forwarded optimistically and the API rejects it if
// genuinely unsupported.
const UNKNOWN_MODEL_CAPABILITIES = createCapabilities({
    supportedEfforts: STANDARD_EFFORTS,
    restrictsSamplingParams: false,
    maxTokensParameter: 'max_tokens',
});
const SAMPLING_RESTRICTED_STANDARD_CAPABILITIES = createCapabilities({
    supportedEfforts: STANDARD_EFFORTS,
    restrictsSamplingParams: true,
});
const GPT_5_MAX_REASONING_CAPABILITIES = createCapabilities({
    supportedEfforts: MAX_EFFORTS,
    restrictsSamplingParams: true,
});
const GPT_5_MINIMAL_REASONING_CAPABILITIES = createCapabilities({
    supportedEfforts: MINIMAL_EFFORTS,
    restrictsSamplingParams: true,
});
const GPT_5_PRO_REASONING_CAPABILITIES = createCapabilities({
    supportedEfforts: PRO_EFFORTS,
    restrictsSamplingParams: true,
});
const GPT_5_HIGH_REASONING_CAPABILITIES = createCapabilities({
    supportedEfforts: HIGH_EFFORT,
    restrictsSamplingParams: true,
});
// GPT-6 reasons by default. `minimal` is clamped to `low` and `max` is sent
// as `max`. Astra, GPT-6.3 Astra, GPT-6.2 Astra, GPT-6.2 Sol, GPT-6.1 Sol, and
// GPT-6.1 Terra reject Chat Completions function tools; Astra, GPT-6.2 Astra,
// GPT-6.2 Sol, and GPT-6.1 Sol also do not accept `none`. GPT-6 Sol and Luna
// keep function calling supported, so the adapter forwards tools and reasoning
// unchanged, the same as GPT-5.6. The Healthcare configurations of GPT-6.3
// Astra, GPT-6.2 Astra, GPT-6 Astra, GPT-6.2 Sol, GPT-6.1 Sol, GPT-6.1 Terra,
// and GPT-6 Luna pair the base model with a clinical harness on the Responses
// API and share the base model's profile. GPT-6.3 Astra and its Healthcare configuration also accept
// audio on the Responses API.
const GPT_6_EFFORTS = [
    'low',
    'medium',
    'high',
    'max',
] as const satisfies readonly ReasoningEffort[];
const GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES = withNativeToolDiscovery(
    createCapabilities({
        supportedEfforts: GPT_6_EFFORTS,
        restrictsSamplingParams: true,
        reasoningMode: 'always-on',
        functionCalling: 'unsupported',
        nativeMaxEffort: true,
    })
);
const GPT_6_3_ASTRA_CAPABILITIES = {
    ...GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES,
    modalities: GPT_6_3_ASTRA_MODALITIES,
    responsesAudioInput: true,
} as const satisfies OpenAIModelCapabilities;
// GPT-6.2 Cyber is served on the Responses API only. OpenAI lists text as its
// only input modality and does not list tool search for it.
const GPT_6_2_CYBER_CAPABILITIES = createCapabilities({
    supportedEfforts: GPT_6_EFFORTS,
    restrictsSamplingParams: true,
    modalities: TEXT_ONLY_MODALITIES,
    reasoningMode: 'always-on',
    functionCalling: 'unsupported',
    nativeMaxEffort: true,
});
const GPT_6_SOL_LUNA_CAPABILITIES = withNativeToolDiscovery(
    createCapabilities({
        supportedEfforts: GPT_6_EFFORTS,
        restrictsSamplingParams: true,
        reasoningMode: 'always-on',
        functionCalling: 'supported',
        nativeMaxEffort: true,
    })
);
const GPT_5_4_MAX_REASONING_CAPABILITIES = withNativeToolDiscovery(
    GPT_5_MAX_REASONING_CAPABILITIES
);
const GPT_5_4_PRO_REASONING_CAPABILITIES = withNativeToolDiscovery(
    GPT_5_PRO_REASONING_CAPABILITIES
);

type NoReasoningCapabilitiesConfig = {
    maxTokensParameter: OpenAIChatCompletionsCapabilities['maxTokensParameter'];
    modalities?: ModelCapabilities['modalities'];
    strictToolSchemas?: ModelCapabilities['tools']['strictSchemas'];
    functionCalling?: OpenAIChatCompletionsFunctionCalling;
};

function createNoReasoningCapabilities({
    maxTokensParameter,
    modalities = MULTIMODAL_INPUT_MODALITIES,
    strictToolSchemas = SUPPORTED_TOOL_SCHEMA_STRICTNESS,
    functionCalling = 'supported',
}: NoReasoningCapabilitiesConfig): OpenAIModelCapabilities {
    return {
        reasoning: {
            mode: 'unsupported',
            supportedEfforts: [],
            restrictsSamplingParams: false,
            supportedToolChoices: ['auto', 'none', 'required', 'tool'],
        },
        modalities,
        tools: {
            strictSchemas: strictToolSchemas,
            toolDiscovery: 'emulated',
        },
        messages: { systemPlacement: 'anywhere' },
        chatCompletions: {
            maxTokensParameter,
            functionCalling,
        },
        nativeMaxEffort: false,
        responsesAudioInput: false,
    };
}

const NO_REASONING_CAPABILITIES = createNoReasoningCapabilities({
    maxTokensParameter: 'max_tokens',
});
const NO_REASONING_EFFORT_TEXT_ONLY_CAPABILITIES =
    createNoReasoningCapabilities({
        maxTokensParameter: 'max_completion_tokens',
        modalities: TEXT_ONLY_MODALITIES,
    });
const AUDIO_CAPABILITIES = createNoReasoningCapabilities({
    maxTokensParameter: 'max_completion_tokens',
    modalities: OPENAI_AUDIO_INPUT_MODALITIES,
    strictToolSchemas: UNSUPPORTED_TOOL_SCHEMA_STRICTNESS,
});
const GPT_4O_AUDIO_CAPABILITIES = createNoReasoningCapabilities({
    maxTokensParameter: 'max_tokens',
    modalities: OPENAI_AUDIO_INPUT_MODALITIES,
    strictToolSchemas: UNSUPPORTED_TOOL_SCHEMA_STRICTNESS,
});

const O_SERIES_MAX_REASONING_CAPABILITIES = createCapabilities({
    supportedEfforts: MAX_EFFORTS,
    restrictsSamplingParams: false,
});
const O_SERIES_TEXT_ONLY_CAPABILITIES = createCapabilities({
    supportedEfforts: STANDARD_EFFORTS,
    restrictsSamplingParams: false,
    modalities: TEXT_ONLY_MODALITIES,
});

// Models that predate Structured Outputs: OpenAI rejects strict function
// tools on them through both the Responses and Chat Completions APIs.
const LEGACY_NO_STRICT_TOOLS_CAPABILITIES = createNoReasoningCapabilities({
    maxTokensParameter: 'max_tokens',
    strictToolSchemas: UNSUPPORTED_TOOL_SCHEMA_STRICTNESS,
});
const LEGACY_NO_STRICT_TOOLS_TEXT_ONLY_CAPABILITIES =
    createNoReasoningCapabilities({
        maxTokensParameter: 'max_tokens',
        modalities: TEXT_ONLY_MODALITIES,
        strictToolSchemas: UNSUPPORTED_TOOL_SCHEMA_STRICTNESS,
    });

export const OPENAI_MODEL_CAPABILITIES = {
    'gpt-4o-2024-05-13': LEGACY_NO_STRICT_TOOLS_CAPABILITIES,
    'gpt-6.3-astra': GPT_6_3_ASTRA_CAPABILITIES,
    'gpt-6.3-astra-healthcare': GPT_6_3_ASTRA_CAPABILITIES,
    'gpt-6.2-astra': GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES,
    'gpt-6.2-astra-healthcare': GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES,
    'gpt-6.2-sol': GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES,
    'gpt-6.2-sol-healthcare': GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES,
    'gpt-6.2-cyber': GPT_6_2_CYBER_CAPABILITIES,
    'gpt-6.1-sol': GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES,
    'gpt-6.1-sol-healthcare': GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES,
    'gpt-6.1-terra': GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES,
    'gpt-6.1-terra-healthcare': GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES,
    'gpt-6-astra': GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES,
    'gpt-6-astra-healthcare': GPT_6_NO_CHAT_FUNCTION_CALLING_CAPABILITIES,
    'gpt-6-sol': GPT_6_SOL_LUNA_CAPABILITIES,
    'gpt-6-luna': GPT_6_SOL_LUNA_CAPABILITIES,
    'gpt-6-luna-healthcare': GPT_6_SOL_LUNA_CAPABILITIES,
    'gpt-5.6-sol': GPT_5_4_MAX_REASONING_CAPABILITIES,
    'gpt-5.6-terra': withNativeToolDiscovery(
        SAMPLING_RESTRICTED_STANDARD_CAPABILITIES
    ),
    'gpt-5.6-luna': withNativeToolDiscovery(
        SAMPLING_RESTRICTED_STANDARD_CAPABILITIES
    ),
    'gpt-5.5': GPT_5_4_MAX_REASONING_CAPABILITIES,
    // OpenAI does not list tool search for gpt-5.5-pro and gpt-5.4-nano.
    'gpt-5.5-pro': GPT_5_PRO_REASONING_CAPABILITIES,
    'gpt-5.4': GPT_5_4_MAX_REASONING_CAPABILITIES,
    'gpt-5.4-pro': GPT_5_4_PRO_REASONING_CAPABILITIES,
    'gpt-5.4-mini': GPT_5_4_MAX_REASONING_CAPABILITIES,
    'gpt-5.4-nano': GPT_5_MAX_REASONING_CAPABILITIES,
    'gpt-5.3-codex': GPT_5_MAX_REASONING_CAPABILITIES,
    'gpt-5.2': GPT_5_MAX_REASONING_CAPABILITIES,
    'gpt-5.2-codex': GPT_5_MAX_REASONING_CAPABILITIES,
    'gpt-5.2-pro': GPT_5_MAX_REASONING_CAPABILITIES,
    'gpt-5.1-codex': GPT_5_MAX_REASONING_CAPABILITIES,
    'gpt-5.1-codex-max': GPT_5_MAX_REASONING_CAPABILITIES,
    'gpt-5.1-codex-mini': GPT_5_MAX_REASONING_CAPABILITIES,
    'gpt-5.1': SAMPLING_RESTRICTED_STANDARD_CAPABILITIES,
    'gpt-5': GPT_5_MINIMAL_REASONING_CAPABILITIES,
    'gpt-5-mini': GPT_5_MINIMAL_REASONING_CAPABILITIES,
    'gpt-5-nano': GPT_5_MINIMAL_REASONING_CAPABILITIES,
    'gpt-5-pro': GPT_5_HIGH_REASONING_CAPABILITIES,
    'gpt-5-codex': GPT_5_MAX_REASONING_CAPABILITIES,
    'o3-pro': O_SERIES_MAX_REASONING_CAPABILITIES,
    o3: DEFAULT_CAPABILITIES,
    'o3-mini': O_SERIES_TEXT_ONLY_CAPABILITIES,
    'o4-mini': DEFAULT_CAPABILITIES,
    o1: DEFAULT_CAPABILITIES,
    'o1-mini': NO_REASONING_EFFORT_TEXT_ONLY_CAPABILITIES,
    'gpt-4.1': NO_REASONING_CAPABILITIES,
    'gpt-4.1-mini': NO_REASONING_CAPABILITIES,
    'gpt-4.1-nano': NO_REASONING_CAPABILITIES,
    'gpt-4o': NO_REASONING_CAPABILITIES,
    'gpt-4o-mini': NO_REASONING_CAPABILITIES,
    'gpt-4-turbo': LEGACY_NO_STRICT_TOOLS_CAPABILITIES,
    'gpt-3.5-turbo': LEGACY_NO_STRICT_TOOLS_TEXT_ONLY_CAPABILITIES,
    'gpt-audio-1.5': AUDIO_CAPABILITIES,
    'gpt-audio': AUDIO_CAPABILITIES,
    'gpt-audio-mini': AUDIO_CAPABILITIES,
    'gpt-4o-audio-preview': GPT_4O_AUDIO_CAPABILITIES,
    'gpt-4o-mini-audio-preview': GPT_4O_AUDIO_CAPABILITIES,
    [UNKNOWN_MODEL]: UNKNOWN_MODEL_CAPABILITIES,
} as const satisfies ModelCapabilitiesRegistry<OpenAIModelCapabilities>;

const OPENAI_REASONING_EFFORT_MAP: Record<
    ReasoningEffort,
    'minimal' | 'low' | 'medium' | 'high' | 'xhigh'
> = {
    minimal: 'minimal',
    low: 'low',
    medium: 'medium',
    high: 'high',
    max: 'xhigh',
};

type OpenAIReasoningEffort =
    | 'minimal'
    | 'low'
    | 'medium'
    | 'high'
    | 'xhigh'
    | 'max';

export function getOpenAIModelCapabilities(
    modelId: string
): OpenAIModelCapabilities {
    return (
        getRegisteredModelCapabilities(
            OPENAI_MODEL_CAPABILITIES,
            getFineTuneBaseModelId(modelId) ?? modelId
        ) ?? UNKNOWN_MODEL_CAPABILITIES
    );
}

const FINE_TUNE_MODEL_ID_PATTERN = /^ft:([^:]+):/;

/**
 * Fine-tuned models are named `ft:<base-model>:<org>:<suffix>:<id>` and share
 * the base model's capabilities, including its strict tool schema support.
 */
export function getFineTuneBaseModelId(modelId: string): string | undefined {
    return FINE_TUNE_MODEL_ID_PATTERN.exec(modelId)?.[1];
}

function hasResponsesAudioInput(
    capabilities: ModelCapabilities & { responsesAudioInput?: boolean }
): boolean {
    return capabilities.responsesAudioInput === true;
}

function withoutAudioInput<TCapabilities extends ModelCapabilities>(
    capabilities: TCapabilities
): TCapabilities {
    return {
        ...capabilities,
        modalities: {
            input: capabilities.modalities.input.filter(
                (modality) => modality !== 'audio'
            ),
            output: capabilities.modalities.output,
        },
    };
}

/**
 * Responses drops audio unless `responsesAudioInput` is set. Chat Completions
 * audio models keep the default and are served through `provider.chat`.
 */
export function toOpenAIResponsesCapabilities<
    TCapabilities extends ModelCapabilities,
>(capabilities: TCapabilities): TCapabilities {
    if (
        !capabilities.modalities.input.includes('audio') ||
        hasResponsesAudioInput(capabilities)
    ) {
        return capabilities;
    }

    return withoutAudioInput(capabilities);
}

/** Chat Completions has no deferred tool loading. */
export function toOpenAIChatCompletionsCapabilities<
    TCapabilities extends ModelCapabilities,
>(capabilities: TCapabilities): TCapabilities {
    const chatCapabilities =
        capabilities.tools.toolDiscovery === 'emulated'
            ? capabilities
            : {
                  ...capabilities,
                  tools: {
                      ...capabilities.tools,
                      toolDiscovery: 'emulated',
                  },
              };

    if (
        !hasResponsesAudioInput(capabilities) ||
        !chatCapabilities.modalities.input.includes('audio')
    ) {
        return chatCapabilities;
    }

    return withoutAudioInput(chatCapabilities);
}

export function normalizeModelId(modelId: string): string {
    return stripModelDateSuffix(modelId);
}

/**
 * `nativeMaxEffort` on the resolved capabilities wins, including an explicit
 * `false`. When unset (e.g. plain `ModelCapabilities` passed for a built-in
 * model id), the built-in OpenAI registry decides.
 */
export function toOpenAIReasoningEffort(
    effort: ReasoningEffort,
    modelId: string,
    capabilities: OpenAICompatibleModelCapabilities
): OpenAIReasoningEffort {
    if (
        effort === 'max' &&
        (capabilities.nativeMaxEffort ??
            getOpenAIModelCapabilities(modelId).nativeMaxEffort)
    ) {
        return 'max';
    }

    return OPENAI_REASONING_EFFORT_MAP[effort];
}
