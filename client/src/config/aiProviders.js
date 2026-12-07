export const AI_PROVIDERS = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    defaultModel: 'gemini-3.1-flash-lite',
    placeholder: 'AIza...',
    description: 'Google AI Studio API key',
    badgeClass: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60'
  },
  {
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    defaultModel: 'llama-3.3-70b-versatile',
    placeholder: 'gsk_...',
    description: 'Groq Cloud fast inference key',
    badgeClass: 'bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/60'
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    shortName: 'Anthropic',
    defaultModel: 'claude-3-5-sonnet-20241022',
    placeholder: 'sk-ant-...',
    description: 'Anthropic Claude API key',
    badgeClass: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
  },
  {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    placeholder: 'sk-...',
    description: 'OpenAI Platform API key',
    badgeClass: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    defaultModel: 'openai/gpt-4o-mini',
    placeholder: 'sk-or-...',
    description: 'OpenRouter unified API key',
    badgeClass: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60'
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    defaultModel: 'deepseek-chat',
    placeholder: 'sk-...',
    description: 'DeepSeek Platform API key',
    badgeClass: 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800/60'
  },
  {
    id: 'mistral',
    name: 'Mistral',
    shortName: 'Mistral',
    defaultModel: 'mistral-small-latest',
    placeholder: 'Mistral API key...',
    description: 'Mistral AI Platform key',
    badgeClass: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
  },
  {
    id: 'custom',
    name: 'Custom (OpenAI-Compatible)',
    shortName: 'Custom',
    defaultModel: 'default',
    placeholder: 'API key...',
    description: 'Any OpenAI-compatible chat completions endpoint',
    badgeClass: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
  }
];

export const QUICK_SETUP_PROVIDER_IDS = ['gemini', 'groq', 'anthropic', 'openai'];

export const getProviderMeta = (providerId) =>
  AI_PROVIDERS.find((p) => p.id === (providerId || '').toLowerCase()) || AI_PROVIDERS[0];
