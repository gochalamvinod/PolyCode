import React, { useState, useEffect, useRef } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { AI_PROVIDERS, getProviderMeta } from '../../config/aiProviders';
import { createApiKeyEntry } from '../../utils/apiKeysStorage';
import {
  KeyRound,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';

const MAX_API_KEYS = 30;

const EMPTY_FORM = {
  provider: 'gemini',
  apiKey: '',
  model: '',
  baseUrl: '',
  label: ''
};

export const ApiKeysModal = ({ isOpen, onClose, apiKeys, onSaveApiKeys }) => {
  const [draftKeys, setDraftKeys] = useState([]);
  const [newKeyForm, setNewKeyForm] = useState(EMPTY_FORM);
  const [revealedIds, setRevealedIds] = useState({});
  const [showNewKeySecret, setShowNewKeySecret] = useState(false);
  const [showAdvancedAdd, setShowAdvancedAdd] = useState(false);
  const [expandedEditIds, setExpandedEditIds] = useState({});
  const [formError, setFormError] = useState('');
  const keyInputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setDraftKeys(apiKeys.map((k) => ({ ...k })));
      setNewKeyForm(EMPTY_FORM);
      setRevealedIds({});
      setShowNewKeySecret(false);
      setShowAdvancedAdd(false);
      setExpandedEditIds({});
      setFormError('');
    }
  }, [isOpen, apiKeys]);

  const toggleReveal = (id) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleExpandedEdit = (id) => {
    setExpandedEditIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleUpdateKey = (id, field, value) => {
    setDraftKeys((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [field]: value };
        if (field === 'provider' && value !== 'custom') {
          updated.baseUrl = '';
        }
        return updated;
      })
    );
    setFormError('');
  };

  const handleMoveKey = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= draftKeys.length) return;
    setDraftKeys((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleDeleteKey = (id) => {
    setDraftKeys((prev) => prev.filter((item) => item.id !== id));
    setFormError('');
  };

  const validateEntry = (entry) => {
    if (!entry.apiKey.trim()) {
      return 'Please enter an API key.';
    }
    if (entry.provider === 'custom') {
      if (!entry.baseUrl.trim()) {
        return 'Base URL is required for Custom OpenAI-Compatible providers.';
      }
      try {
        const parsed = new URL(entry.baseUrl.trim());
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return 'Custom Base URL must start with http:// or https://';
        }
      } catch {
        return 'Please enter a valid Custom Base URL (e.g., https://api.example.com/v1/chat/completions).';
      }
    }
    return '';
  };

  const handleAddKeyFromForm = () => {
    const err = validateEntry(newKeyForm);
    if (err) {
      setFormError(err);
      return;
    }

    if (draftKeys.length >= MAX_API_KEYS) {
      setFormError(`Maximum of ${MAX_API_KEYS} API keys allowed.`);
      return;
    }

    const entry = createApiKeyEntry(newKeyForm);
    setDraftKeys((prev) => [...prev, entry]);
    setNewKeyForm((prev) => ({
      ...EMPTY_FORM,
      provider: prev.provider
    }));
    setShowNewKeySecret(false);
    setFormError('');
    keyInputRef.current?.focus();
  };

  const handleSaveAll = () => {
    const finalKeys = [...draftKeys];

    if (newKeyForm.apiKey.trim()) {
      const err = validateEntry(newKeyForm);
      if (err) {
        setFormError(err);
        return;
      }
      finalKeys.push(createApiKeyEntry(newKeyForm));
    }

    for (const keyItem of finalKeys) {
      const err = validateEntry(keyItem);
      if (err) {
        setFormError(err);
        return;
      }
    }

    if (finalKeys.length > MAX_API_KEYS) {
      setFormError(`A maximum of ${MAX_API_KEYS} API keys can be saved.`);
      return;
    }

    onSaveApiKeys(finalKeys);
    onClose();
  };

  const handleClearAll = () => {
    setDraftKeys([]);
    setNewKeyForm(EMPTY_FORM);
    setFormError('');
  };

  const selectedAddProviderMeta = getProviderMeta(newKeyForm.provider);
  const enabledCount = draftKeys.filter((k) => k.enabled && k.apiKey.trim()).length;

  // Count how many keys exist per provider for clearer numbering when user adds multiple of the same provider
  const providerCounts = draftKeys.reduce((acc, item) => {
    acc[item.provider] = (acc[item.provider] || 0) + 1;
    return acc;
  }, {});

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="API Keys & Automatic Fallback" maxWidth="max-w-2xl">
      <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300">
        {/* Local Privacy & Fallback Explanation */}
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 text-blue-900 dark:text-blue-200">
          <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5 leading-relaxed">
            <p className="font-semibold">Multiple keys per provider with automatic failover</p>
            <p className="text-[11px] text-blue-800/90 dark:text-blue-300/90">
              Add as many keys as you want for Gemini, Groq, Anthropic, OpenAI, or any supported provider. Keys stay in your browser&apos;s <span className="font-mono">localStorage</span> and are tried from <strong>#1 downward</strong> until one succeeds.
            </p>
          </div>
        </div>

        {/* Error Message */}
        {formError && (
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-200 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{formError}</span>
          </div>
        )}

        {/* Add Key Form */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-emerald-500" />
              Add API Key
            </span>
            <button
              type="button"
              onClick={() => setShowAdvancedAdd((prev) => !prev)}
              className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
            >
              {showAdvancedAdd ? 'Hide options' : 'Model & label'}
            </button>
          </div>

          {/* Provider Selector Chips */}
          <div className="flex flex-wrap gap-1.5">
            {AI_PROVIDERS.map((p) => {
              const active = newKeyForm.provider === p.id;
              const count = providerCounts[p.id] || 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setNewKeyForm((prev) => ({
                      ...prev,
                      provider: p.id,
                      baseUrl: p.id === 'custom' ? prev.baseUrl : ''
                    }));
                    setFormError('');
                    keyInputRef.current?.focus();
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-all ${
                    active
                      ? 'bg-blue-600 text-white border-blue-500 shadow-xs'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{p.shortName}</span>
                  {count > 0 && (
                    <span
                      className={`px-1.5 py-0 rounded-full text-[9px] font-mono font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                ref={keyInputRef}
                type={showNewKeySecret ? 'text' : 'password'}
                value={newKeyForm.apiKey}
                onChange={(e) => {
                  setNewKeyForm((prev) => ({ ...prev, apiKey: e.target.value }));
                  setFormError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddKeyFromForm();
                  }
                }}
                placeholder={`Enter ${selectedAddProviderMeta.name} key (${selectedAddProviderMeta.placeholder})`}
                autoComplete="off"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-2 pl-3 pr-9 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={() => setShowNewKeySecret((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label={showNewKeySecret ? 'Hide API key' : 'Show API key'}
              >
                {showNewKeySecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <Button
              variant="secondary"
              size="md"
              onClick={handleAddKeyFromForm}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              className="shrink-0"
            >
              Add Key
            </Button>
          </div>

          {(newKeyForm.provider === 'custom' || showAdvancedAdd) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">
                  Model Override <span className="text-slate-400">(Default: {selectedAddProviderMeta.defaultModel})</span>
                </label>
                <input
                  type="text"
                  value={newKeyForm.model}
                  onChange={(e) => setNewKeyForm((prev) => ({ ...prev, model: e.target.value }))}
                  placeholder={selectedAddProviderMeta.defaultModel}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-1.5 px-2.5 text-[11px] font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">Label (Optional)</label>
                <input
                  type="text"
                  value={newKeyForm.label}
                  onChange={(e) => setNewKeyForm((prev) => ({ ...prev, label: e.target.value }))}
                  placeholder={`e.g. ${selectedAddProviderMeta.shortName} Account 2`}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-1.5 px-2.5 text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              {newKeyForm.provider === 'custom' && (
                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-slate-500 mb-1">Custom Endpoint Base URL *</label>
                  <input
                    type="url"
                    value={newKeyForm.baseUrl}
                    onChange={(e) => {
                      setNewKeyForm((prev) => ({ ...prev, baseUrl: e.target.value }));
                      setFormError('');
                    }}
                    placeholder="https://api.example.com/v1/chat/completions"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-1.5 px-2.5 text-[11px] font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            Select a provider, paste a key, and click <strong>Add Key</strong> (or press <kbd className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[10px]">Enter</kbd>). You can add multiple keys for the same provider or mix providers.
          </p>
        </div>

        {/* Fallback Priority Chain */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-blue-500" />
              Fallback Priority Chain ({enabledCount} active / {draftKeys.length} total)
            </span>
            {draftKeys.length > 0 && (
              <span className="text-[11px] text-slate-500">Tried #1 → #{draftKeys.length}</span>
            )}
          </div>

          {draftKeys.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-center text-slate-500 dark:text-slate-400 text-[11px]">
              No user API keys added yet. When none are added, PolyCode uses the server&apos;s default environment key (if configured).
            </div>
          ) : (
            <div className="space-y-2">
              {draftKeys.map((item, idx) => {
                const meta = getProviderMeta(item.provider);
                const isRevealed = Boolean(revealedIds[item.id]);
                const isExpanded = Boolean(expandedEditIds[item.id]) || item.provider === 'custom';
                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border transition-colors ${
                      item.enabled
                        ? 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800'
                        : 'bg-slate-100/60 dark:bg-slate-900/30 border-slate-200/70 dark:border-slate-800/50 opacity-65'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px] font-bold">
                          #{idx + 1} {idx === 0 ? 'Primary' : 'Fallback'}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${meta.badgeClass}`}>
                          {meta.name}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 truncate max-w-[140px]">
                          {item.model || meta.defaultModel}
                        </span>
                        {item.label && (
                          <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                            · {item.label}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveKey(idx, -1)}
                          disabled={idx === 0}
                          title="Move up in priority"
                          className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveKey(idx, 1)}
                          disabled={idx === draftKeys.length - 1}
                          title="Move down in priority"
                          className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>

                        {/* Enable / Disable switch */}
                        <button
                          type="button"
                          onClick={() => handleUpdateKey(item.id, 'enabled', !item.enabled)}
                          title={item.enabled ? 'Disable key' : 'Enable key'}
                          aria-label={item.enabled ? 'Disable key' : 'Enable key'}
                          className={`mx-1 w-8 h-4 flex items-center rounded-full p-0.5 transition-colors ${
                            item.enabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <div
                            className={`bg-white w-3 h-3 rounded-full shadow-xs transform transition-transform ${
                              item.enabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteKey(item.id)}
                          title="Remove key"
                          className="p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Key Input & Options */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <input
                          type={isRevealed ? 'text' : 'password'}
                          value={item.apiKey}
                          onChange={(e) => handleUpdateKey(item.id, 'apiKey', e.target.value)}
                          placeholder={meta.placeholder}
                          autoComplete="off"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-1.5 pl-2.5 pr-8 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => toggleReveal(item.id)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          aria-label={isRevealed ? 'Hide API key' : 'Show API key'}
                        >
                          {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleExpandedEdit(item.id)}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
                      >
                        {isExpanded ? 'Hide Options' : 'Model / Label'}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-1">Model Override (Optional)</label>
                          <input
                            type="text"
                            value={item.model}
                            onChange={(e) => handleUpdateKey(item.id, 'model', e.target.value)}
                            placeholder={`Default: ${meta.defaultModel}`}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-1 px-2 text-[11px] font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-1">Label (Optional)</label>
                          <input
                            type="text"
                            value={item.label}
                            onChange={(e) => handleUpdateKey(item.id, 'label', e.target.value)}
                            placeholder={`e.g. Personal ${meta.shortName}`}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-1 px-2 text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        {item.provider === 'custom' && (
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] text-slate-500 mb-1">Custom Endpoint Base URL *</label>
                            <input
                              type="url"
                              value={item.baseUrl}
                              onChange={(e) => handleUpdateKey(item.id, 'baseUrl', e.target.value)}
                              placeholder="https://api.example.com/v1/chat/completions"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-1 px-2 text-[11px] font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
          <div>
            {draftKeys.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear All Keys
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="accent" size="sm" onClick={handleSaveAll}>
              Save API Keys
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
