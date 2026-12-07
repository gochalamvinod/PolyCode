import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import axios from 'axios';
import app from '../app.js';
import { conversionSchema } from '../validators/conversionValidator.js';
import {
  requestAiConversion,
  runWithApiKeyFallback,
  maskApiKey,
  sanitizeErrorMessage
} from '../services/aiService.js';
import { validateAiResponseStructure } from '../services/validatorService.js';
import { ApiError } from '../utils/ApiError.js';

describe('conversionValidator apiKeys schema', () => {
  const basePayload = {
    sourceLanguage: 'python',
    targetLanguage: 'javascript',
    sourceCode: 'print("hello")'
  };

  it('accepts multiple keys for the same and different providers', () => {
    const parsed = conversionSchema.safeParse({
      ...basePayload,
      apiKeys: [
        { provider: 'Gemini', apiKey: 'AIzaTestKeyNumberOne12345' },
        { provider: 'gemini', apiKey: 'AIzaTestKeyNumberTwo67890', label: 'Backup Gemini' },
        { provider: 'GROQ', apiKey: 'gsk_test_key_1234567890' },
        { provider: 'anthropic', apiKey: 'sk-ant-test-key-1234567890' },
        { provider: 'openai', apiKey: 'sk-openai-test-key-1234567890' }
      ]
    });

    assert.equal(parsed.success, true);
    assert.equal(parsed.data.apiKeys.length, 5);
    assert.equal(parsed.data.apiKeys[0].provider, 'gemini');
    assert.equal(parsed.data.apiKeys[2].provider, 'groq');
  });

  it('rejects custom provider without baseUrl or with metadata SSRF URL', () => {
    const missingUrl = conversionSchema.safeParse({
      ...basePayload,
      apiKeys: [{ provider: 'custom', apiKey: 'sk-custom-123456' }]
    });
    assert.equal(missingUrl.success, false);

    const metadataUrl = conversionSchema.safeParse({
      ...basePayload,
      apiKeys: [
        {
          provider: 'custom',
          apiKey: 'sk-custom-123456',
          baseUrl: 'http://169.254.169.254/latest/meta-data'
        }
      ]
    });
    assert.equal(metadataUrl.success, false);
  });

  it('rejects empty apiKey or unsupported provider', () => {
    const emptyKey = conversionSchema.safeParse({
      ...basePayload,
      apiKeys: [{ provider: 'gemini', apiKey: '   ' }]
    });
    assert.equal(emptyKey.success, false);

    const badProvider = conversionSchema.safeParse({
      ...basePayload,
      apiKeys: [{ provider: 'unknown_llm', apiKey: 'abc123456789' }]
    });
    assert.equal(badProvider.success, false);
  });
});

describe('API key masking & error sanitization', () => {
  it('masks keys and strips secrets from error messages and query strings', () => {
    const rawKey = 'AIzaSySecretKeyValue123456789';
    assert.equal(maskApiKey(rawKey), 'AIza...6789');

    const rawErr = `Request failed for https://generativelanguage.googleapis.com/v1beta/models/gemini:generateContent?key=${rawKey} using ${rawKey}`;
    const sanitized = sanitizeErrorMessage(rawErr, rawKey);

    assert.equal(sanitized.includes(rawKey), false);
    assert.equal(sanitized.includes('key=***'), true);
  });
});

describe('requestAiConversion multi-key fallback', () => {
  let postMock;

  beforeEach(() => {
    postMock = null;
  });

  afterEach(() => {
    if (postMock) {
      postMock.mock.restore();
    }
  });

  it('falls back from failed primary key to next working key across providers', async () => {
    const calls = [];
    postMock = mock.method(axios, 'post', async (url, payload, config) => {
      calls.push({ url, headers: config?.headers });

      // 1st call: Gemini key fails with 401
      if (url.includes('generativelanguage.googleapis.com')) {
        const err = new Error('Request failed with status code 401');
        err.response = {
          status: 401,
          data: { error: { message: 'API key not valid. Please pass a valid API key.' } }
        };
        throw err;
      }

      // 2nd call: Groq key fails with 429 rate limit
      if (url.includes('api.groq.com')) {
        const err = new Error('Rate limit exceeded');
        err.response = {
          status: 429,
          data: { error: { message: 'Rate limit reached for model' } }
        };
        throw err;
      }

      // 3rd call: Anthropic key succeeds
      if (url.includes('api.anthropic.com')) {
        return {
          data: {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  convertedCode: 'console.log("hello");',
                  summary: 'Converted print to console.log',
                  explanation: ['Mapped print() to console.log()'],
                  warnings: [],
                  assumptions: [],
                  confidence: 'high'
                })
              }
            ]
          }
        };
      }

      throw new Error(`Unexpected URL: ${url}`);
    });

    const { result, meta } = await requestAiConversion({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      apiKeys: [
        { provider: 'gemini', apiKey: 'AIzaInvalidKeyOne12345' },
        { provider: 'groq', apiKey: 'gsk_RateLimitedKeyTwo67890' },
        { provider: 'anthropic', apiKey: 'sk-ant-ValidKeyThree99999' }
      ],
      validateResponse: validateAiResponseStructure
    });

    assert.equal(calls.length, 3);
    assert.equal(result.convertedCode, 'console.log("hello");');
    assert.equal(meta.provider, 'anthropic');
    assert.equal(meta.fallbackUsed, true);
    assert.equal(meta.attemptNumber, 3);
    assert.equal(meta.failedAttempts.length, 2);
    assert.equal(meta.failedAttempts[0].provider, 'gemini');
    assert.equal(meta.failedAttempts[1].provider, 'groq');
  });

  it('falls back between multiple keys of the same provider', async () => {
    postMock = mock.method(axios, 'post', async (url) => {
      if (url.includes('AIzaFirstBadKey1111')) {
        const err = new Error('Quota exceeded');
        err.response = { status: 429, data: { error: { message: 'Quota exceeded' } } };
        throw err;
      }

      if (url.includes('AIzaSecondGoodKey2222')) {
        return {
          data: {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        convertedCode: 'console.log(42);',
                        summary: 'OK',
                        explanation: [],
                        warnings: [],
                        assumptions: [],
                        confidence: 'high'
                      })
                    }
                  ]
                }
              }
            ]
          }
        };
      }

      throw new Error(`Unexpected URL: ${url}`);
    });

    const { result, meta } = await requestAiConversion({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      apiKeys: [
        { provider: 'gemini', apiKey: 'AIzaFirstBadKey1111' },
        { provider: 'gemini', apiKey: 'AIzaSecondGoodKey2222' }
      ],
      validateResponse: validateAiResponseStructure
    });

    assert.equal(result.convertedCode, 'console.log(42);');
    assert.equal(meta.provider, 'gemini');
    assert.equal(meta.attemptNumber, 2);
    assert.equal(meta.fallbackUsed, true);
  });

  it('throws "Please check your API keys" and sanitizes secrets when all keys fail', async () => {
    const secret1 = 'AIzaSuperSecretOne1234567';
    const secret2 = 'gsk_SuperSecretTwo7654321';

    postMock = mock.method(axios, 'post', async (url) => {
      const err = new Error(`Failed calling ${url}`);
      err.response = {
        status: 401,
        data: { error: { message: `Invalid key ${url.includes('groq') ? secret2 : secret1}` } }
      };
      throw err;
    });

    await assert.rejects(
      async () => {
        await requestAiConversion({
          systemPrompt: 'sys',
          userPrompt: 'usr',
          apiKeys: [
            { provider: 'gemini', apiKey: secret1 },
            { provider: 'groq', apiKey: secret2 }
          ],
          validateResponse: validateAiResponseStructure
        });
      },
      (err) => {
        assert.equal(err instanceof ApiError, true);
        assert.equal(err.code, 'ALL_API_KEYS_FAILED');
        assert.equal(err.statusCode, 502);
        assert.match(err.message, /please check your api keys/i);

        const serialized = JSON.stringify(err.details);
        assert.equal(serialized.includes(secret1), false);
        assert.equal(serialized.includes(secret2), false);
        assert.equal(err.details.attempts.length, 2);
        return true;
      }
    );
  });

  it('falls back when an earlier provider returns invalid/empty convertedCode', async () => {
    const { result, meta } = await runWithApiKeyFallback(
      [
        { provider: 'openai', apiKey: 'sk-first-empty-12345', source: 'user' },
        { provider: 'groq', apiKey: 'gsk-second-valid-67890', source: 'user' }
      ],
      async (candidate) => {
        const raw =
          candidate.provider === 'openai'
            ? { convertedCode: '' }
            : { convertedCode: 'print(1)', summary: 'Done' };
        return validateAiResponseStructure(raw);
      }
    );

    assert.equal(result.convertedCode, 'print(1)');
    assert.equal(meta.provider, 'groq');
    assert.equal(meta.fallbackUsed, true);
  });

  it('throws AI_PROVIDER_NOT_CONFIGURED with check keys hint when neither user nor server keys exist', async () => {
    await assert.rejects(
      async () => {
        await requestAiConversion({
          systemPrompt: 'sys',
          userPrompt: 'usr',
          apiKeys: []
        });
      },
      (err) => {
        assert.equal(err instanceof ApiError, true);
        assert.equal(err.code, 'AI_PROVIDER_NOT_CONFIGURED');
        assert.equal(err.statusCode, 503);
        assert.match(err.message, /please check your api keys/i);
        return true;
      }
    );
  });
});

describe('client apiKeysStorage helpers', () => {
  it('stores, filters disabled keys, and builds API payload safely', async () => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    };

    try {
      const {
        createApiKeyEntry,
        saveStoredApiKeys,
        loadStoredApiKeys,
        getActiveApiKeysPayload,
        maskClientApiKey
      } = await import('../../client/src/utils/apiKeysStorage.js');

      const keys = [
        createApiKeyEntry({ provider: 'gemini', apiKey: 'AIzaKeyOne123456789', enabled: true }),
        createApiKeyEntry({ provider: 'groq', apiKey: 'gsk_DisabledKey12345', enabled: false }),
        createApiKeyEntry({ provider: 'anthropic', apiKey: 'sk-ant-KeyTwo9876543', model: 'claude-3-5-sonnet-20241022', enabled: true }),
        createApiKeyEntry({ provider: 'custom', apiKey: 'sk-custom-key-11111', baseUrl: 'https://api.example.com/v1/chat/completions', enabled: true })
      ];

      saveStoredApiKeys(keys);
      const loaded = loadStoredApiKeys();
      assert.equal(loaded.length, 4);

      const payload = getActiveApiKeysPayload(loaded);
      assert.equal(payload.length, 3);
      assert.deepEqual(
        payload.map((p) => p.provider),
        ['gemini', 'anthropic', 'custom']
      );
      assert.equal(payload[1].model, 'claude-3-5-sonnet-20241022');
      assert.equal(payload[2].baseUrl, 'https://api.example.com/v1/chat/completions');
      assert.equal(maskClientApiKey('AIzaKeyOne123456789'), 'AIza...6789');
    } finally {
      delete globalThis.localStorage;
    }
  });
});

describe('POST /api/v1/conversions HTTP integration', () => {
  let server;
  let baseUrl;
  let postMock;

  beforeEach(async () => {
    postMock = null;
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    if (postMock) postMock.mock.restore();
    await new Promise((resolve) => server.close(resolve));
  });

  it('succeeds via fallback key over Express route when first key fails', async () => {
    postMock = mock.method(axios, 'post', async (url) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        const err = new Error('Unauthorized');
        err.response = { status: 403, data: { error: { message: 'Invalid Gemini key' } } };
        throw err;
      }
      if (url.includes('api.groq.com')) {
        return {
          data: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    convertedCode: 'console.log("ok");',
                    summary: 'Converted print',
                    explanation: ['Mapped print to console.log'],
                    warnings: [],
                    assumptions: [],
                    confidence: 'high'
                  })
                }
              }
            ]
          }
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const res = await fetch(`${baseUrl}/api/v1/conversions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceLanguage: 'python',
        targetLanguage: 'javascript',
        sourceCode: 'print("ok")',
        apiKeys: [
          { provider: 'gemini', apiKey: 'AIzaBadKey123456' },
          { provider: 'groq', apiKey: 'gsk_GoodKey987654' }
        ]
      })
    });

    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.convertedCode, 'console.log("ok");');
    assert.equal(json.data.aiMetadata.provider, 'groq');
    assert.equal(json.data.aiMetadata.fallbackUsed, true);
  });

  it('returns HTTP 502 with "Please check your API keys" when all supplied keys fail', async () => {
    postMock = mock.method(axios, 'post', async () => {
      const err = new Error('Unauthorized');
      err.response = { status: 401, data: { error: { message: 'Bad key provided' } } };
      throw err;
    });

    const res = await fetch(`${baseUrl}/api/v1/conversions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceLanguage: 'python',
        targetLanguage: 'javascript',
        sourceCode: 'print("fail")',
        apiKeys: [
          { provider: 'gemini', apiKey: 'AIzaFailOne111111' },
          { provider: 'anthropic', apiKey: 'sk-ant-FailTwo222222' }
        ]
      })
    });

    const json = await res.json();
    assert.equal(res.status, 502);
    assert.equal(json.success, false);
    assert.equal(json.error.code, 'ALL_API_KEYS_FAILED');
    assert.match(json.message, /please check your api keys/i);
    assert.equal(json.error.details.attempts.length, 2);
  });
});
