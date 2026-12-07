import axios from 'axios';
import {
  aiConfig,
  AI_PROVIDERS,
  getDefaultModelForProvider,
  getServerKeyCandidates
} from '../config/aiConfig.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Strips markdown code fences if LLM accidentally wrapped JSON
 */
export const extractJsonFromText = (rawText) => {
  if (!rawText) return null;
  let text = rawText.trim();

  // Strip ```json ... ``` or ``` ... ```
  if (text.startsWith('```')) {
    text = text.replace(/^```[a-zA-Z]*\n?/, '').replace(/\n?```$/, '').trim();
  }

  // Find first { and last }
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    text = text.substring(firstBrace, lastBrace + 1);
  }

  try {
    return JSON.parse(text);
  } catch (err) {
    throw new ApiError(
      502,
      `Failed to parse AI response into structured JSON: ${err.message}`,
      'AI_MALFORMED_JSON',
      { rawPreview: text.substring(0, 300) }
    );
  }
};

export const maskApiKey = (apiKey) => {
  if (!apiKey || typeof apiKey !== 'string') return '';
  const trimmed = apiKey.trim();
  if (trimmed.length <= 8) return '***';
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
};

export const sanitizeErrorMessage = (rawMessage, apiKey = '') => {
  let msg = String(rawMessage || 'Unknown AI provider error');
  msg = msg.replace(/([?&]key=)[^&\s"']+/gi, '$1***');
  if (apiKey && apiKey.trim().length > 0) {
    const trimmed = apiKey.trim();
    const masked = maskApiKey(trimmed);
    msg = msg.split(trimmed).join(masked);
  }
  return msg;
};

/**
 * Call Google Gemini API
 */
const callGemini = async ({ systemPrompt, userPrompt, apiKey, model, baseUrl, allowRetry = false }) => {
  const resolvedModel = model || AI_PROVIDERS.gemini.defaultModel;
  const endpointBase = (baseUrl || AI_PROVIDERS.gemini.endpoint).replace(/\/+$/, '');
  const url = `${endpointBase}/models/${encodeURIComponent(resolvedModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }]
      }
    ],
    systemInstruction: {
      parts: [{ text: systemPrompt }]
    },
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json'
    }
  };

  const maxAttempts = allowRetry ? 3 : 1;
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await axios.post(url, payload, {
        headers: { 'Content-Type': 'application/json' },
        timeout: aiConfig.timeoutMs
      });

      const candidate = response.data?.candidates?.[0];
      if (!candidate || !candidate.content?.parts?.[0]?.text) {
        throw new ApiError(502, 'Gemini returned an empty candidate response.', 'AI_EMPTY_RESPONSE');
      }

      return extractJsonFromText(candidate.content.parts[0].text);
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      const msg = sanitizeErrorMessage(err.response?.data?.error?.message || err.message || '', apiKey);
      // If single-key mode hits temporary high demand or rate limit, retry with backoff
      if (allowRetry && (status === 503 || status === 429 || msg.includes('high demand')) && attempt < maxAttempts) {
        console.warn(`[Gemini Retry] Attempt ${attempt} encountered: ${msg}. Retrying in ${attempt * 1.5}s...`);
        await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
};

/**
 * Call OpenAI or OpenAI-Compatible API (OpenAI, Groq, OpenRouter, DeepSeek, Mistral, Ollama, Custom)
 */
const callOpenAICompatible = async ({
  systemPrompt,
  userPrompt,
  apiKey,
  model,
  endpoint,
  defaultModel,
  extraHeaders = {}
}) => {
  const resolvedModel = model || defaultModel;

  const payload = {
    model: resolvedModel,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    response_format: { type: 'json_object' },
    temperature: 0.1
  };

  const headers = {
    'Content-Type': 'application/json',
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    ...extraHeaders
  };

  const response = await axios.post(endpoint, payload, {
    headers,
    timeout: aiConfig.timeoutMs
  });

  const content = response.data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new ApiError(502, 'AI provider returned an empty completion.', 'AI_EMPTY_RESPONSE');
  }

  return extractJsonFromText(content);
};

/**
 * Call Anthropic Claude API
 */
const callAnthropic = async ({ systemPrompt, userPrompt, apiKey, model, baseUrl }) => {
  const resolvedModel = model || AI_PROVIDERS.anthropic.defaultModel;
  const endpointBase = (baseUrl || AI_PROVIDERS.anthropic.endpoint).replace(/\/+$/, '');
  const url = `${endpointBase}/messages`;

  const payload = {
    model: resolvedModel,
    max_tokens: 4096,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
    temperature: 0.1
  };

  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01'
  };

  const response = await axios.post(url, payload, {
    headers,
    timeout: aiConfig.timeoutMs
  });

  const textBlock = response.data?.content?.find((c) => c.type === 'text');
  if (!textBlock || !textBlock.text) {
    throw new ApiError(502, 'Anthropic returned an empty response message.', 'AI_EMPTY_RESPONSE');
  }

  return extractJsonFromText(textBlock.text);
};

/**
 * Invokes a single AI provider candidate.
 */
const invokeProviderCandidate = async ({ candidate, systemPrompt, userPrompt, allowRetry }) => {
  const provider = (candidate.provider || '').toLowerCase();
  const providerMeta = AI_PROVIDERS[provider];

  if (!providerMeta) {
    throw new ApiError(400, `Unsupported AI provider specified: "${provider}"`, 'UNSUPPORTED_AI_PROVIDER');
  }

  if (providerMeta.requiresKey && (!candidate.apiKey || candidate.apiKey.trim() === '')) {
    throw new ApiError(400, `Missing API key for provider "${providerMeta.name}".`, 'MISSING_API_KEY');
  }

  if (provider === 'gemini') {
    return await callGemini({
      systemPrompt,
      userPrompt,
      apiKey: candidate.apiKey,
      model: candidate.model || providerMeta.defaultModel,
      baseUrl: candidate.baseUrl,
      allowRetry
    });
  }

  if (provider === 'anthropic') {
    return await callAnthropic({
      systemPrompt,
      userPrompt,
      apiKey: candidate.apiKey,
      model: candidate.model || providerMeta.defaultModel,
      baseUrl: candidate.baseUrl
    });
  }

  if (providerMeta.protocol === 'openai') {
    const endpoint = provider === 'custom'
      ? candidate.baseUrl
      : (candidate.baseUrl || providerMeta.endpoint);

    if (!endpoint) {
      throw new ApiError(400, 'Custom AI provider selected, but Base URL is not configured.', 'AI_CONFIG_ERROR');
    }

    return await callOpenAICompatible({
      systemPrompt,
      userPrompt,
      apiKey: candidate.apiKey,
      model: candidate.model || providerMeta.defaultModel,
      endpoint,
      defaultModel: providerMeta.defaultModel
    });
  }

  throw new ApiError(400, `Unsupported AI provider protocol for "${provider}"`, 'UNSUPPORTED_AI_PROVIDER');
};

const normalizeUserApiKeys = (apiKeys = []) => {
  if (!Array.isArray(apiKeys)) return [];

  return apiKeys
    .filter((item) => item && typeof item.apiKey === 'string' && item.apiKey.trim().length > 0)
    .map((item, idx) => {
      const provider = String(item.provider || '').trim().toLowerCase();
      const providerMeta = AI_PROVIDERS[provider];
      const resolvedModel =
        typeof item.model === 'string' && item.model.trim()
          ? item.model.trim()
          : getDefaultModelForProvider(provider);

      return {
        provider,
        apiKey: item.apiKey.trim(),
        model: resolvedModel,
        baseUrl: provider === 'custom' && typeof item.baseUrl === 'string' ? item.baseUrl.trim() : '',
        label:
          typeof item.label === 'string' && item.label.trim()
            ? item.label.trim()
            : `${providerMeta?.name || provider} #${idx + 1}`,
        source: 'user'
      };
    });
};

const extractSanitizedFailure = (err, candidate) => {
  if (err instanceof ApiError) {
    return {
      status: err.statusCode,
      code: err.code,
      reason: sanitizeErrorMessage(err.message, candidate.apiKey)
    };
  }

  if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
    return {
      status: 504,
      code: 'AI_TIMEOUT',
      reason: `Request timed out after ${aiConfig.timeoutMs / 1000}s`
    };
  }

  const rawMsg =
    err.response?.data?.error?.message ||
    err.response?.data?.message ||
    err.message ||
    'Unknown communication error';

  return {
    status: err.response?.status || 502,
    code: 'AI_COMMUNICATION_ERROR',
    reason: sanitizeErrorMessage(rawMsg, candidate.apiKey)
  };
};

/**
 * Executes an async operation across an ordered list of API key candidates,
 * falling back to the next key on any failure.
 */
export const runWithApiKeyFallback = async (candidates, invokeCandidate) => {
  const failedAttempts = [];
  const allowRetry = candidates.length === 1;

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const providerMeta = AI_PROVIDERS[candidate.provider];
    const resolvedModel = candidate.model || getDefaultModelForProvider(candidate.provider);

    try {
      const result = await invokeCandidate(candidate, { allowRetry, attemptIndex: i });
      return {
        result,
        meta: {
          provider: candidate.provider,
          providerName: providerMeta?.name || candidate.provider,
          model: resolvedModel,
          label: candidate.label || providerMeta?.name || candidate.provider,
          attemptNumber: i + 1,
          totalKeysTried: i + 1,
          totalKeysAvailable: candidates.length,
          fallbackUsed: i > 0,
          usedUserKeys: candidate.source === 'user',
          failedAttempts
        }
      };
    } catch (err) {
      const failure = extractSanitizedFailure(err, candidate);
      const masked = maskApiKey(candidate.apiKey);

      failedAttempts.push({
        attempt: i + 1,
        provider: candidate.provider,
        providerName: providerMeta?.name || candidate.provider,
        label: candidate.label || providerMeta?.name || candidate.provider,
        maskedKey: masked,
        model: resolvedModel,
        ...failure
      });

      console.warn(
        `[AI Fallback] Key #${i + 1} (${candidate.provider}${masked ? ` ${masked}` : ''}) failed (${failure.status}): ${failure.reason}`
      );
    }
  }

  throw new ApiError(
    502,
    'All API keys failed. Please check your API keys.',
    'ALL_API_KEYS_FAILED',
    {
      totalAttempts: failedAttempts.length,
      attempts: failedAttempts
    }
  );
};

/**
 * Main AI Dispatcher with automatic sequential API key fallback
 */
export const requestAiConversion = async ({
  systemPrompt,
  userPrompt,
  apiKeys = [],
  validateResponse = null
}) => {
  const userCandidates = normalizeUserApiKeys(apiKeys);
  const usingUserKeys = userCandidates.length > 0;
  const candidates = usingUserKeys
    ? userCandidates
    : getServerKeyCandidates().map((k) => ({ ...k, source: 'server' }));

  if (candidates.length === 0) {
    throw new ApiError(
      503,
      'No AI API keys are configured. Please add your API keys in the frontend or configure AI_API_KEY on the server. Please check your API keys.',
      'AI_PROVIDER_NOT_CONFIGURED',
      {
        provider: aiConfig.provider,
        instructions: 'Add API keys via the API Keys panel in the UI or configure AI_API_KEY in .env.'
      }
    );
  }

  return await runWithApiKeyFallback(candidates, async (candidate, { allowRetry }) => {
    const rawOutput = await invokeProviderCandidate({
      candidate,
      systemPrompt,
      userPrompt,
      allowRetry
    });
    return typeof validateResponse === 'function' ? validateResponse(rawOutput) : rawOutput;
  });
};
