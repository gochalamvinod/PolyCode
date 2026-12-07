import { AI_PROVIDERS } from '../config/aiProviders.js';

const STORAGE_KEY = 'polycode_api_keys';
const VALID_PROVIDER_IDS = new Set(AI_PROVIDERS.map((p) => p.id));

export const generateKeyId = () =>
  `key_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

export const createApiKeyEntry = ({
  provider = 'gemini',
  apiKey = '',
  model = '',
  baseUrl = '',
  label = '',
  enabled = true
}) => {
  const normalizedProvider = VALID_PROVIDER_IDS.has(String(provider).toLowerCase())
    ? String(provider).toLowerCase()
    : 'gemini';

  return {
    id: generateKeyId(),
    provider: normalizedProvider,
    apiKey: String(apiKey || '').trim(),
    model: String(model || '').trim(),
    baseUrl: normalizedProvider === 'custom' ? String(baseUrl || '').trim() : '',
    label: String(label || '').trim(),
    enabled: Boolean(enabled)
  };
};

export const loadStoredApiKeys = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((item) => item && typeof item.apiKey === 'string' && item.apiKey.trim().length > 0)
      .map((item) => ({
        id: item.id || generateKeyId(),
        provider: VALID_PROVIDER_IDS.has(String(item.provider).toLowerCase())
          ? String(item.provider).toLowerCase()
          : 'gemini',
        apiKey: item.apiKey.trim(),
        model: typeof item.model === 'string' ? item.model.trim() : '',
        baseUrl:
          String(item.provider).toLowerCase() === 'custom' && typeof item.baseUrl === 'string'
            ? item.baseUrl.trim()
            : '',
        label: typeof item.label === 'string' ? item.label.trim() : '',
        enabled: item.enabled !== false
      }));
  } catch {
    return [];
  }
};

export const saveStoredApiKeys = (keys) => {
  const sanitized = (Array.isArray(keys) ? keys : [])
    .filter((item) => item && typeof item.apiKey === 'string' && item.apiKey.trim().length > 0)
    .map((item) => ({
      id: item.id || generateKeyId(),
      provider: VALID_PROVIDER_IDS.has(String(item.provider).toLowerCase())
        ? String(item.provider).toLowerCase()
        : 'gemini',
      apiKey: item.apiKey.trim(),
      model: typeof item.model === 'string' ? item.model.trim() : '',
      baseUrl:
        String(item.provider).toLowerCase() === 'custom' && typeof item.baseUrl === 'string'
          ? item.baseUrl.trim()
          : '',
      label: typeof item.label === 'string' ? item.label.trim() : '',
      enabled: item.enabled !== false
    }));

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors gracefully
  }

  return sanitized;
};

export const getActiveApiKeysPayload = (keys) =>
  (Array.isArray(keys) ? keys : [])
    .filter((item) => item && item.enabled !== false && typeof item.apiKey === 'string' && item.apiKey.trim().length > 0)
    .map((item) => ({
      provider: item.provider,
      apiKey: item.apiKey.trim(),
      ...(item.model?.trim() ? { model: item.model.trim() } : {}),
      ...(item.provider === 'custom' && item.baseUrl?.trim() ? { baseUrl: item.baseUrl.trim() } : {}),
      ...(item.label?.trim() ? { label: item.label.trim() } : {})
    }));

export const maskClientApiKey = (apiKey) => {
  if (!apiKey || typeof apiKey !== 'string') return '';
  const trimmed = apiKey.trim();
  if (trimmed.length <= 8) return '***';
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
};
