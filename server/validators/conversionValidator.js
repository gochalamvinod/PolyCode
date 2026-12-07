import { z } from 'zod';
import { aiConfig, USER_CONFIGURABLE_PROVIDERS } from '../config/aiConfig.js';
import { SUPPORTED_LANGUAGES } from '../config/languages.js';

const validLanguageIds = SUPPORTED_LANGUAGES.map((l) => l.id);

const isPrivateOrMetadataHost = (hostname) => {
  const host = hostname.toLowerCase();
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host.startsWith('169.254.')
  ) {
    return true;
  }

  if (process.env.NODE_ENV === 'production') {
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith('fc00:') ||
      host.startsWith('fe80:')
    ) {
      return true;
    }
  }

  return false;
};

const isValidCustomBaseUrl = (value) => {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
      return false;
    }
    return !isPrivateOrMetadataHost(parsed.hostname);
  } catch {
    return false;
  }
};

const apiKeyItemSchema = z
  .object({
    provider: z.preprocess(
      (val) => (typeof val === 'string' ? val.trim().toLowerCase() : val),
      z.enum(USER_CONFIGURABLE_PROVIDERS, {
        errorMap: () => ({
          message: `Unsupported AI provider. Must be one of: ${USER_CONFIGURABLE_PROVIDERS.join(', ')}`
        })
      })
    ),
    apiKey: z
      .string({ required_error: 'API key is required' })
      .trim()
      .min(1, 'API key cannot be empty')
      .max(500, 'API key exceeds maximum allowed length'),
    model: z.string().trim().max(120).optional().default(''),
    baseUrl: z.string().trim().max(500).optional().default(''),
    label: z.string().trim().max(80).optional().default('')
  })
  .superRefine((item, ctx) => {
    if (item.provider === 'custom') {
      if (!item.baseUrl) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['baseUrl'],
          message: 'Base URL is required for custom AI providers'
        });
      } else if (!isValidCustomBaseUrl(item.baseUrl)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['baseUrl'],
          message: 'Invalid or disallowed custom AI base URL'
        });
      }
    }
  });

export const conversionSchema = z
  .object({
    sourceLanguage: z
      .string({ required_error: 'Source language is required' })
      .trim()
      .toLowerCase()
      .refine((val) => validLanguageIds.includes(val), {
        message: `Unsupported source language. Must be one of: ${validLanguageIds.join(', ')}`
      }),
    targetLanguage: z
      .string({ required_error: 'Target language is required' })
      .trim()
      .toLowerCase()
      .refine((val) => validLanguageIds.includes(val), {
        message: `Unsupported target language. Must be one of: ${validLanguageIds.join(', ')}`
      }),
    sourceCode: z
      .string({ required_error: 'Source code cannot be empty' })
      .trim()
      .min(1, 'Source code cannot be empty')
      .max(
        aiConfig.maxCodeLength,
        `Source code exceeds maximum allowed length of ${aiConfig.maxCodeLength} characters`
      ),
    settings: z
      .object({
        conversionStyle: z
          .enum(['idiomatic', 'preserve_structure', 'simple_readable'])
          .default('idiomatic'),
        conversionDetail: z
          .enum(['basic', 'detailed', 'with_explanations'])
          .default('detailed'),
        codePreferences: z
          .enum(['preserve_algorithm', 'optimize_safe', 'readable_verbose'])
          .default('preserve_algorithm'),
        addComments: z.boolean().default(true),
        verifyComplexity: z.boolean().default(true)
      })
      .optional()
      .default({}),
    additionalInstructions: z.string().max(1000).optional().default(''),
    apiKeys: z
      .array(apiKeyItemSchema)
      .max(30, 'A maximum of 30 API keys can be supplied per request')
      .optional()
      .default([])
  })
  .refine((data) => data.sourceLanguage !== data.targetLanguage, {
    message: 'Source and target programming languages must be different',
    path: ['targetLanguage']
  });
