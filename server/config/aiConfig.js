import './loadEnv.js';

export const AI_PROVIDERS = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    defaultModel: 'gemini-3.1-flash-lite',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta',
    protocol: 'gemini',
    requiresKey: true
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    defaultModel: 'llama-3.3-70b-versatile',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    protocol: 'openai',
    requiresKey: true
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    defaultModel: 'claude-3-5-sonnet-20241022',
    endpoint: 'https://api.anthropic.com/v1',
    protocol: 'anthropic',
    requiresKey: true
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    protocol: 'openai',
    requiresKey: true
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    defaultModel: 'openai/gpt-4o-mini',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    protocol: 'openai',
    requiresKey: true
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    defaultModel: 'deepseek-chat',
    endpoint: 'https://api.deepseek.com/chat/completions',
    protocol: 'openai',
    requiresKey: true
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral',
    defaultModel: 'mistral-small-latest',
    endpoint: 'https://api.mistral.ai/v1/chat/completions',
    protocol: 'openai',
    requiresKey: true
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama (Local)',
    defaultModel: 'codellama',
    endpoint: 'http://localhost:11434/v1/chat/completions',
    protocol: 'openai',
    requiresKey: false
  },
  custom: {
    id: 'custom',
    name: 'Custom (OpenAI-Compatible)',
    defaultModel: 'default',
    endpoint: '',
    protocol: 'openai',
    requiresKey: true
  }
};

export const USER_CONFIGURABLE_PROVIDERS = [
  'gemini',
  'groq',
  'anthropic',
  'openai',
  'openrouter',
  'deepseek',
  'mistral',
  'custom'
];

export const getDefaultModelForProvider = (provider) => {
  const normalized = (provider || '').toLowerCase();
  return AI_PROVIDERS[normalized]?.defaultModel || 'gemini-3.1-flash-lite';
};

const primaryProvider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();

export const aiConfig = {
  provider: primaryProvider,
  apiKey: process.env.AI_API_KEY || '',
  baseUrl: process.env.AI_BASE_URL || '',
  model: process.env.AI_MODEL || getDefaultModelForProvider(primaryProvider),
  maxCodeLength: parseInt(process.env.MAX_CODE_LENGTH, 10) || 50000,
  timeoutMs: parseInt(process.env.AI_TIMEOUT_MS, 10) || 45000
};

const parseCommaKeys = (rawValue) =>
  String(rawValue || '')
    .split(/[\r\n,]+/)
    .map((key) => key.trim())
    .filter(Boolean);

const PROVIDER_ENV_VARS = [
  { provider: 'gemini', envVar: 'GEMINI_API_KEY' },
  { provider: 'groq', envVar: 'GROQ_API_KEY' },
  { provider: 'anthropic', envVar: 'ANTHROPIC_API_KEY' },
  { provider: 'openai', envVar: 'OPENAI_API_KEY' },
  { provider: 'openrouter', envVar: 'OPENROUTER_API_KEY' },
  { provider: 'deepseek', envVar: 'DEEPSEEK_API_KEY' },
  { provider: 'mistral', envVar: 'MISTRAL_API_KEY' }
];

/**
 * Returns ordered, deduplicated server-side API key candidates from environment variables.
 */
export const getServerKeyCandidates = () => {
  const candidates = [];
  const seen = new Set();

  const pushCandidate = (candidate) => {
    const dedupeKey = `${candidate.provider}:${candidate.apiKey}:${candidate.baseUrl || ''}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    candidates.push(candidate);
  };

  if (aiConfig.provider === 'ollama') {
    pushCandidate({
      provider: 'ollama',
      apiKey: aiConfig.apiKey || '',
      model: aiConfig.model || getDefaultModelForProvider('ollama'),
      baseUrl: aiConfig.baseUrl || AI_PROVIDERS.ollama.endpoint,
      label: 'Server Ollama'
    });
  } else {
    const primaryKeys = [
      ...parseCommaKeys(aiConfig.apiKey),
      ...parseCommaKeys(process.env.AI_API_KEYS)
    ];

    primaryKeys.forEach((key, idx) => {
      pushCandidate({
        provider: aiConfig.provider,
        apiKey: key,
        model: aiConfig.model || getDefaultModelForProvider(aiConfig.provider),
        baseUrl: aiConfig.baseUrl || '',
        label: primaryKeys.length > 1 ? `Server ${aiConfig.provider} #${idx + 1}` : `Server ${aiConfig.provider}`
      });
    });
  }

  // Secondary provider-specific environment keys for automatic server-side fallback
  for (const { provider, envVar } of PROVIDER_ENV_VARS) {
    const keys = parseCommaKeys(process.env[envVar]);
    keys.forEach((key, idx) => {
      pushCandidate({
        provider,
        apiKey: key,
        model: getDefaultModelForProvider(provider),
        baseUrl: '',
        label: keys.length > 1 ? `Server ${provider} #${idx + 1}` : `Server ${provider}`
      });
    });
  }

  return candidates;
};

export const getAIConfigStatus = () => {
  const serverCandidates = getServerKeyCandidates();
  return {
    isConfigured: serverCandidates.length > 0,
    provider: aiConfig.provider,
    model: aiConfig.model,
    hasBaseUrl: Boolean(aiConfig.baseUrl),
    maxCodeLength: aiConfig.maxCodeLength,
    serverKeyCount: serverCandidates.length
  };
};
