import { api } from './api';

export const conversionService = {
  async convertCode({
    sourceLanguage,
    targetLanguage,
    sourceCode,
    settings,
    additionalInstructions,
    apiKeys = []
  }) {
    return await api.post('/conversions', {
      sourceLanguage,
      targetLanguage,
      sourceCode,
      settings,
      additionalInstructions,
      ...(Array.isArray(apiKeys) && apiKeys.length > 0 ? { apiKeys } : {})
    });
  },

  async getConversions(params = {}) {
    return await api.get('/conversions', { params });
  },

  async getConversionById(id) {
    return await api.get(`/conversions/${id}`);
  },

  async deleteConversion(id) {
    return await api.delete(`/conversions/${id}`);
  }
};
