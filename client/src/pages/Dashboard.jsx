import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { SourceEditor } from '../components/editor/SourceEditor';
import { TargetEditor } from '../components/editor/TargetEditor';
import { ConversionControls } from '../components/conversion/ConversionControls';
import { ConversionResult } from '../components/conversion/ConversionResult';
import { ConversionSettingsModal } from '../components/conversion/ConversionSettingsModal';
import { SaveProjectModal } from '../components/conversion/SaveProjectModal';
import { ApiKeysModal } from '../components/conversion/ApiKeysModal';
import { SUPPORTED_LANGUAGES, getLanguageById } from '../config/languages';
import { getProviderMeta } from '../config/aiProviders';
import {
  loadStoredApiKeys,
  saveStoredApiKeys,
  getActiveApiKeysPayload
} from '../utils/apiKeysStorage';
import { conversionService } from '../services/conversionService';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, RefreshCw, KeyRound } from 'lucide-react';
import { Button } from '../components/common/Button';

export const Dashboard = () => {
  const location = useLocation();
  const { user } = useAuth();
  const { success, error, warning } = useToast();

  // Primary Workspace State
  const [sourceLanguage, setSourceLanguage] = useState(
    user?.preferredSourceLanguage || 'python'
  );
  const [targetLanguage, setTargetLanguage] = useState(
    user?.preferredTargetLanguage || 'javascript'
  );
  const [sourceCode, setSourceCode] = useState('');
  const [convertedCode, setConvertedCode] = useState('');
  const [conversionResult, setConversionResult] = useState(null);
  const [isConverting, setIsConverting] = useState(false);
  const [apiError, setApiError] = useState(null);

  // Settings & Modals
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isApiKeysOpen, setIsApiKeysOpen] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [userApiKeys, setUserApiKeys] = useState(() => loadStoredApiKeys());
  const [settings, setSettings] = useState({
    conversionStyle: 'idiomatic',
    conversionDetail: 'detailed',
    codePreferences: 'preserve_algorithm',
    addComments: true,
    verifyComplexity: true
  });
  const [additionalInstructions, setAdditionalInstructions] = useState('');

  const activeApiKeys = useMemo(() => getActiveApiKeysPayload(userApiKeys), [userApiKeys]);

  const handleSaveApiKeys = (updatedKeys) => {
    const saved = saveStoredApiKeys(updatedKeys);
    setUserApiKeys(saved);
    setApiError(null);
    const activeCount = getActiveApiKeysPayload(saved).length;
    success(
      activeCount > 0
        ? `Saved ${activeCount} active API ${activeCount === 1 ? 'key' : 'keys'} for automatic fallback`
        : 'Cleared user API keys (using server default if configured)'
    );
  };

  // Initialize with starter code or location state (from History / Projects)
  useEffect(() => {
    if (location.state?.reuse) {
      const { srcLang, tgtLang, srcCode, tgtCode, result } = location.state.reuse;
      if (srcLang) setSourceLanguage(srcLang);
      if (tgtLang) setTargetLanguage(tgtLang);
      if (srcCode) setSourceCode(srcCode);
      if (tgtCode) setConvertedCode(tgtCode);
      if (result) setConversionResult(result);
    } else if (!sourceCode) {
      const initialLang = getLanguageById('python');
      setSourceCode(initialLang.sampleCode);
    }
  }, [location.state]);

  // Load sample code for currently selected source language
  const handleLoadSample = () => {
    const langObj = getLanguageById(sourceLanguage);
    if (langObj && langObj.sampleCode) {
      setSourceCode(langObj.sampleCode);
      success(`Loaded ${langObj.name} sample`);
    }
  };

  // Swap Languages cleanly without losing code
  const handleSwapLanguages = () => {
    const oldSource = sourceLanguage;
    const oldTarget = targetLanguage;
    const oldSourceCode = sourceCode;
    const oldConvertedCode = convertedCode;

    setSourceLanguage(oldTarget);
    setTargetLanguage(oldSource);

    if (convertedCode) {
      setSourceCode(oldConvertedCode);
      setConvertedCode(oldSourceCode);
    }
    setConversionResult(null);
    setApiError(null);
  };

  // Clear workspace
  const handleClearAll = () => {
    setSourceCode('');
    setConvertedCode('');
    setConversionResult(null);
    setApiError(null);
  };

  // Main Conversion Action
  const handleConvert = useCallback(async () => {
    if (!sourceCode.trim()) {
      warning('Please provide source code to convert.');
      return;
    }

    if (sourceLanguage === targetLanguage) {
      warning('Source and target languages cannot be identical.');
      return;
    }

    if (isConverting) return;

    try {
      setIsConverting(true);
      setApiError(null);

      const response = await conversionService.convertCode({
        sourceLanguage,
        targetLanguage,
        sourceCode,
        settings,
        additionalInstructions,
        apiKeys: activeApiKeys
      });

      if (response?.data) {
        setConvertedCode(response.data.convertedCode);
        setConversionResult(response.data);
        const meta = response.data.aiMetadata;
        if (meta?.fallbackUsed) {
          success(
            `Transpiled to ${response.data.targetName} using fallback key #${meta.attemptNumber} (${meta.providerName})`
          );
        } else {
          success(`Transpiled to ${response.data.targetName}`);
        }
      }
    } catch (err) {
      setApiError(err);
      error(err.message || 'Conversion failed.');
    } finally {
      setIsConverting(false);
    }
  }, [sourceCode, sourceLanguage, targetLanguage, settings, additionalInstructions, activeApiKeys, isConverting, success, error, warning]);

  // Keyboard shortcut listener (Ctrl + Enter to convert)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleConvert();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleConvert]);

  const sourceObj = getLanguageById(sourceLanguage);
  const targetObj = getLanguageById(targetLanguage);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-4 space-y-4">
      {/* Workbench Toolbar */}
      <ConversionControls
        sourceLanguage={sourceLanguage}
        targetLanguage={targetLanguage}
        onSourceLanguageChange={(newLang) => {
          if (newLang === targetLanguage) setTargetLanguage(sourceLanguage);
          setSourceLanguage(newLang);
        }}
        onTargetLanguageChange={(newLang) => {
          if (newLang === sourceLanguage) setSourceLanguage(targetLanguage);
          setTargetLanguage(newLang);
        }}
        onSwapLanguages={handleSwapLanguages}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenApiKeys={() => setIsApiKeysOpen(true)}
        activeApiKeyCount={activeApiKeys.length}
        onClearAll={handleClearAll}
        onLoadSample={handleLoadSample}
        onConvert={handleConvert}
        isConverting={isConverting}
        hasSourceCode={Boolean(sourceCode.trim())}
      />

      {/* Error Notice */}
      {apiError && (
        <div className="p-3.5 rounded-lg border border-rose-300 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200 text-xs flex flex-col sm:flex-row items-start justify-between gap-3 animate-fade-in">
          <div className="flex items-start gap-2.5 flex-1">
            <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5 flex-1">
              <h4 className="font-semibold text-rose-950 dark:text-rose-100">
                {apiError.code === 'ALL_API_KEYS_FAILED' || apiError.code === 'AI_PROVIDER_NOT_CONFIGURED'
                  ? 'API Key Issue'
                  : 'Conversion Discrepancy'}
              </h4>
              <p className="text-rose-800 dark:text-zinc-300">
                {apiError.message || 'An error occurred during conversion.'}
              </p>
              {Array.isArray(apiError.details?.attempts) && apiError.details.attempts.length > 0 && (
                <ul className="mt-1.5 space-y-1 text-[11px] font-mono text-rose-700 dark:text-rose-300/90 bg-white/60 dark:bg-black/25 p-2 rounded-md border border-rose-200 dark:border-rose-900/50">
                  {apiError.details.attempts.map((attempt) => (
                    <li key={attempt.attempt}>
                      #{attempt.attempt} {attempt.providerName || attempt.provider}
                      {attempt.maskedKey ? ` (${attempt.maskedKey})` : ''}: {attempt.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsApiKeysOpen(true)}
              leftIcon={<KeyRound className="w-3.5 h-3.5" />}
            >
              API Keys
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleConvert}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Retry
            </Button>
          </div>
        </div>
      )}

      {/* Responsive Two-Panel Code Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Left: Source Editor */}
        <SourceEditor
          code={sourceCode}
          onChange={setSourceCode}
          language={sourceLanguage}
        />

        {/* Right: Target Editor */}
        <TargetEditor
          code={convertedCode}
          language={targetLanguage}
          isConverting={isConverting}
          confidence={conversionResult?.confidence}
          complexityAnalysis={conversionResult?.complexityAnalysis}
          onSaveProject={user ? () => setIsSaveModalOpen(true) : null}
        />
      </div>

      {/* Developer Inspection Dock (Summary, Explanations, Warnings) */}
      {conversionResult && <ConversionResult result={conversionResult} />}

      {/* IDE Status Bar */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-mono text-slate-500 dark:text-slate-400 shadow-xs transition-colors">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-slate-700 dark:text-slate-300 font-semibold">Engine Active</span>
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="text-slate-800 dark:text-slate-200">{sourceObj?.name} ➔ {targetObj?.name}</span>
        </div>
        <div className="flex items-center gap-3">
          <span>UTF-8</span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span>Spaces: 4</span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <button
            type="button"
            onClick={() => setIsApiKeysOpen(true)}
            className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:underline font-semibold"
            title="Manage API keys and fallback order"
          >
            <KeyRound className="w-3 h-3" />
            {activeApiKeys.length > 0 ? (
              <span>
                {activeApiKeys.length} {activeApiKeys.length === 1 ? 'Key' : 'Keys'}:{' '}
                {getProviderMeta(activeApiKeys[0].provider).shortName}
                {activeApiKeys.length > 1 ? ` +${activeApiKeys.length - 1}` : ''}
              </span>
            ) : (
              <span>
                {conversionResult?.aiMetadata?.providerName || 'Server AI (Click to Add Keys)'}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Modals */}
      <ApiKeysModal
        isOpen={isApiKeysOpen}
        onClose={() => setIsApiKeysOpen(false)}
        apiKeys={userApiKeys}
        onSaveApiKeys={handleSaveApiKeys}
      />

      <ConversionSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={setSettings}
        additionalInstructions={additionalInstructions}
        onUpdateInstructions={setAdditionalInstructions}
      />

      {user && (
        <SaveProjectModal
          isOpen={isSaveModalOpen}
          onClose={() => setIsSaveModalOpen(false)}
          sourceLanguage={sourceLanguage}
          targetLanguage={targetLanguage}
          sourceCode={sourceCode}
          convertedCode={convertedCode}
          summary={conversionResult?.summary || ''}
        />
      )}
    </div>
  );
};
