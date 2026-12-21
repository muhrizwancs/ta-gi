import React, { useEffect, useState } from 'react';
import {
  Cpu,
  MessageSquare,
  FileSearch,
  Sparkles,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  Play,
  Save,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  AiFeatureConfig,
  AiModelsPayload,
  User,
} from '../types';
import {
  AI_PROVIDER_PRESETS,
  getDefaultCostsForModel,
  getProviderPreset,
} from '../utils/aiModels';

interface AiModelsViewProps {
  currentUser: User;
  onToast: (message: string, type?: 'success' | 'error') => void;
  onNavigateToLogs?: () => void;
}

interface DraftState {
  enabled: boolean;
  provider: string;
  customProviderName: string;
  model: string;
  apiUrl: string;
  apiKeyInput: string;
  clearApiKey: boolean;
  useSharedKey: boolean;
  fallbackToLocal: boolean;
  inputCostPerMillion: string;
  outputCostPerMillion: string;
}

interface TestResult {
  status: string;
  success: boolean;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  reply?: string | null;
  error?: string | null;
}

const FEATURE_META: Record<string, { icon: React.ComponentType<{ className?: string }>; accent: string }> = {
  chatbot: { icon: MessageSquare, accent: 'text-[#0b7d7c] dark:text-teal-300 bg-[#0b7d7c]/10 dark:bg-teal-950/60' },
  ats_scoring: { icon: FileSearch, accent: 'text-[#262467] dark:text-indigo-300 bg-[#262467]/10 dark:bg-indigo-950/60' },
  job_matching: { icon: Sparkles, accent: 'text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/50' },
};

function toDraft(cfg: AiFeatureConfig): DraftState {
  return {
    enabled: cfg.enabled,
    provider: cfg.provider || 'Gemini',
    customProviderName: cfg.customProviderName || '',
    model: cfg.model || 'gemini-2.5-flash',
    apiUrl: cfg.apiUrl || '',
    apiKeyInput: '',
    clearApiKey: false,
    useSharedKey: cfg.useSharedKey,
    fallbackToLocal: cfg.fallbackToLocal,
    inputCostPerMillion: String(cfg.inputCostPerMillion ?? 0),
    outputCostPerMillion: String(cfg.outputCostPerMillion ?? 0),
  };
}

export default function AiModelsView({
  currentUser,
  onToast,
  onNavigateToLogs,
}: AiModelsViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<AiModelsPayload | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [showKey, setShowKey] = useState<Record<string, boolean>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});

  const authHeaders = {
    'Content-Type': 'application/json',
    'X-User-Id': currentUser.id,
  };

  const parseErrorResponse = async (res: Response, fallback: string): Promise<string> => {
    const raw = await res.text().catch(() => '');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.error) return String(parsed.error);
      } catch {
        // non-JSON response body
      }
    }
    if (res.status === 404) {
      return 'AI Models endpoint not found (HTTP 404). Please stop, rebuild, and restart the .NET backend server.';
    }
    if (res.status === 403) {
      return 'Access denied (HTTP 403). Enable AI Models permission in Role Management.';
    }
    const snippet = raw.trim().slice(0, 140);
    return snippet
      ? `${fallback} (HTTP ${res.status}: ${snippet})`
      : `${fallback} (HTTP ${res.status}).`;
  };

  const loadModels = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai-models', { headers: { 'X-User-Id': currentUser.id } });
      if (!res.ok) {
        setError(await parseErrorResponse(res, 'Could not load AI models configuration'));
        return;
      }
      const data = await res.json();
      setPayload(data as AiModelsPayload);
      const nextDrafts: Record<string, DraftState> = {};
      (data.features || []).forEach((f: AiFeatureConfig) => {
        nextDrafts[f.featureKey] = toDraft(f);
      });
      setDrafts(nextDrafts);
    } catch {
      setError('Network error while loading AI models.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadModels();
  }, [currentUser.id]);

  const updateDraft = (featureKey: string, patch: Partial<DraftState>) => {
    setDrafts((prev) => ({
      ...prev,
      [featureKey]: { ...prev[featureKey], ...patch },
    }));
  };

  const handleProviderChange = (featureKey: string, nextProvider: string) => {
    const preset = getProviderPreset(nextProvider);
    const costs = getDefaultCostsForModel(preset.defaultModel);
    const matchesSharedProvider =
      Boolean(payload?.sharedKeyAvailable) &&
      String(payload?.sharedProvider || '').toLowerCase() === nextProvider.toLowerCase();
    updateDraft(featureKey, {
      provider: nextProvider,
      model: preset.defaultModel,
      apiUrl: preset.defaultEndpoint,
      inputCostPerMillion: String(costs.input),
      outputCostPerMillion: String(costs.output),
      useSharedKey: nextProvider !== 'Local' && matchesSharedProvider,
    });
  };

  const handleModelChange = (featureKey: string, nextModel: string, isFreeTier?: boolean) => {
    if (isFreeTier) {
      updateDraft(featureKey, {
        model: nextModel,
        inputCostPerMillion: '0',
        outputCostPerMillion: '0',
      });
      return;
    }
    const costs = getDefaultCostsForModel(nextModel);
    updateDraft(featureKey, {
      model: nextModel,
      ...(costs.input > 0 || costs.output > 0
        ? {
            inputCostPerMillion: String(costs.input),
            outputCostPerMillion: String(costs.output),
          }
        : nextModel.toLowerCase().includes('gemini-2.0-flash') ||
            nextModel.toLowerCase().includes('gemini-1.5-flash') ||
            nextModel.toLowerCase().includes('qwen') ||
            nextModel.toLowerCase().includes('llama')
          ? { inputCostPerMillion: '0', outputCostPerMillion: '0' }
          : {}),
    });
  };

  const saveFeature = async (featureKey: string) => {
    const draft = drafts[featureKey];
    if (!draft) return;
    setSavingKey(featureKey);
    try {
      const res = await fetch(`/api/ai-models/${encodeURIComponent(featureKey)}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          featureKey,
          enabled: draft.enabled,
          provider: draft.provider,
          customProviderName: draft.customProviderName,
          model: draft.model,
          apiUrl: draft.apiUrl,
          apiKey: draft.apiKeyInput.trim() || null,
          clearApiKey: draft.clearApiKey,
          useSharedKey: draft.useSharedKey,
          fallbackToLocal: draft.fallbackToLocal,
          inputCostPerMillion: Number(draft.inputCostPerMillion) || 0,
          outputCostPerMillion: Number(draft.outputCostPerMillion) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data?.error || 'Failed to save model configuration.', 'error');
        return;
      }
      if (data.feature) {
        setPayload((prev) =>
          prev
            ? {
                ...prev,
                features: prev.features.map((f) => (f.featureKey === featureKey ? data.feature : f)),
              }
            : prev
        );
        setDrafts((prev) => ({ ...prev, [featureKey]: toDraft(data.feature) }));
      }
      onToast(`${data.feature?.displayName || featureKey} model saved.`);
    } catch {
      onToast('Network error while saving model.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const testFeature = async (featureKey: string) => {
    setTestingKey(featureKey);
    try {
      const res = await fetch(`/api/ai-models/${encodeURIComponent(featureKey)}/test`, {
        method: 'POST',
        headers: authHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data?.error || 'Model test failed.', 'error');
        return;
      }
      setTestResults((prev) => ({ ...prev, [featureKey]: data as TestResult }));
      onToast(
        data.success
          ? `Test complete (${data.status}, ${data.totalTokens} tokens).`
          : `Test returned ${data.status} — see card details.`,
        data.success ? 'success' : 'error'
      );
    } catch {
      onToast('Network error while testing model.', 'error');
    } finally {
      setTestingKey(null);
    }
  };

  const features = payload?.features || [];
  const activeCount = features.filter((f) => f.enabled).length;
  const externalCount = features.filter((f) => f.enabled && f.provider !== 'Local').length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500 dark:text-slate-400">
        Loading AI model configurations...
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-6 text-sm text-rose-700 dark:text-rose-300 space-y-3">
        <div className="font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={loadModels}
          className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs hover:bg-slate-200 dark:hover:bg-slate-700"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      {/* Page Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#262467]/10 dark:bg-teal-950/60 flex items-center justify-center text-[#262467] dark:text-teal-300">
              <Cpu className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-[#262467] dark:text-white tracking-tight">AI Models</h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Assign a separate AI provider, model, endpoint, and API key to each platform feature.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadModels}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {onNavigateToLogs && (
            <button
              type="button"
              onClick={onNavigateToLogs}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#262467] hover:bg-[#1e1c54] text-white text-xs font-semibold shadow-sm"
            >
              View Model Logs
            </button>
          )}
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Active Features</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {activeCount} / {features.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">External AI vs Local</div>
          <div className="text-2xl font-bold text-[#0b7d7c] dark:text-teal-300 mt-1">
            {externalCount} External · {features.length - externalCount} Local
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Shared Default Key</div>
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-2">
            {payload?.sharedKeyAvailable
              ? `Configured (${payload.sharedProvider} · ${payload.sharedMaskedKey})`
              : 'Not configured yet (add per-feature keys below)'}
          </div>
        </div>
      </div>

      {/* Per-Feature Model Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {features.map((feature) => {
          const draft = drafts[feature.featureKey];
          if (!draft) return null;
          const meta = FEATURE_META[feature.featureKey] || FEATURE_META.chatbot;
          const Icon = meta.icon;
          const preset = getProviderPreset(draft.provider);
          const testRes = testResults[feature.featureKey];
          const isSaving = savingKey === feature.featureKey;
          const isTesting = testingKey === feature.featureKey;

          return (
            <section
              key={feature.featureKey}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.accent}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {feature.displayName}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {feature.description}
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={(e) => updateDraft(feature.featureKey, { enabled: e.target.checked })}
                      className="rounded text-[#0b7d7c] focus:ring-[#0b7d7c]"
                    />
                    Enabled
                  </label>
                </div>

                {/* Provider & Model */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor={`provider-${feature.featureKey}`}
                      className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1"
                    >
                      AI Provider
                    </label>
                    <select
                      id={`provider-${feature.featureKey}`}
                      value={draft.provider}
                      onChange={(e) => handleProviderChange(feature.featureKey, e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 font-medium"
                    >
                      {AI_PROVIDER_PRESETS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor={`model-${feature.featureKey}`}
                      className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Model Name
                    </label>
                    <input
                      id={`model-${feature.featureKey}`}
                      type="text"
                      list={`models-${feature.featureKey}`}
                      value={draft.model}
                      disabled={draft.provider === 'Local'}
                      onChange={(e) => handleModelChange(feature.featureKey, e.target.value)}
                      placeholder="e.g. gemini-2.5-flash"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 font-medium disabled:opacity-60"
                    />
                    {preset.models.length > 0 && (
                      <datalist id={`models-${feature.featureKey}`}>
                        {preset.models.map((m) => (
                          <option key={m} value={m} />
                        ))}
                      </datalist>
                    )}
                  </div>
                </div>

                {preset.modelOptions.length > 0 && draft.provider !== 'Local' && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Quick Select Model
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {preset.modelOptions.map((opt) => {
                        const selected = draft.model === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleModelChange(feature.featureKey, opt.id, opt.freeTier)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                              selected
                                ? 'bg-[#0b7d7c] text-white border-[#0b7d7c]'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {draft.provider === 'Custom' && (
                  <div>
                    <label
                      htmlFor={`custom-${feature.featureKey}`}
                      className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Custom Provider Name
                    </label>
                    <input
                      id={`custom-${feature.featureKey}`}
                      type="text"
                      value={draft.customProviderName}
                      onChange={(e) => updateDraft(feature.featureKey, { customProviderName: e.target.value })}
                      placeholder="e.g. DeepSeek, Mistral, OpenRouter"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}

                {draft.provider !== 'Local' && (
                  <>
                    <div>
                      <label
                        htmlFor={`url-${feature.featureKey}`}
                        className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1"
                      >
                        API Endpoint URL
                      </label>
                      <input
                        id={`url-${feature.featureKey}`}
                        type="url"
                        value={draft.apiUrl}
                        readOnly={draft.provider === 'Gemini'}
                        onChange={(e) => updateDraft(feature.featureKey, { apiUrl: e.target.value })}
                        placeholder={preset.defaultEndpoint}
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200 read-only:opacity-75"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{preset.note}</p>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor={`key-${feature.featureKey}`}
                          className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400"
                        >
                          API Key {feature.hasApiKey ? `(${feature.maskedApiKey})` : '(Not set)'}
                        </label>
                        {feature.hasApiKey && !feature.useSharedKey && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(feature.featureKey, {
                                clearApiKey: !draft.clearApiKey,
                                apiKeyInput: '',
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline"
                          >
                            <Trash2 className="w-3 h-3" />
                            {draft.clearApiKey ? 'Undo clear' : 'Remove key'}
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id={`key-${feature.featureKey}`}
                          type={showKey[feature.featureKey] ? 'text' : 'password'}
                          value={draft.apiKeyInput}
                          disabled={draft.clearApiKey}
                          onChange={(e) =>
                            updateDraft(feature.featureKey, {
                              apiKeyInput: e.target.value,
                              clearApiKey: false,
                              useSharedKey: e.target.value.trim() ? false : draft.useSharedKey,
                            })
                          }
                          placeholder={
                            draft.clearApiKey
                              ? 'Key will be cleared on save'
                              : feature.hasApiKey
                                ? 'Leave blank to keep existing key'
                                : 'Enter feature-specific API key...'
                          }
                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 pr-10 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setShowKey((prev) => ({ ...prev, [feature.featureKey]: !prev[feature.featureKey] }))
                          }
                          aria-label={showKey[feature.featureKey] ? 'Hide API key' : 'Show API key'}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showKey[feature.featureKey] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`incost-${feature.featureKey}`}
                          className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Input Cost ($ / 1M tokens)
                        </label>
                        <input
                          id={`incost-${feature.featureKey}`}
                          type="number"
                          step="0.01"
                          min="0"
                          value={draft.inputCostPerMillion}
                          onChange={(e) => updateDraft(feature.featureKey, { inputCostPerMillion: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`outcost-${feature.featureKey}`}
                          className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Output Cost ($ / 1M tokens)
                        </label>
                        <input
                          id={`outcost-${feature.featureKey}`}
                          type="number"
                          step="0.01"
                          min="0"
                          value={draft.outputCostPerMillion}
                          onChange={(e) => updateDraft(feature.featureKey, { outputCostPerMillion: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-600 dark:text-slate-300">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.useSharedKey}
                          onChange={(e) => updateDraft(feature.featureKey, { useSharedKey: e.target.checked })}
                          className="rounded text-[#0b7d7c]"
                        />
                        Use shared default key if blank
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.fallbackToLocal}
                          onChange={(e) => updateDraft(feature.featureKey, { fallbackToLocal: e.target.checked })}
                          className="rounded text-[#0b7d7c]"
                        />
                        Fallback to local if API fails
                      </label>
                    </div>
                  </>
                )}

                {/* Test feedback banner */}
                {testRes && (
                  <div
                    className={`rounded-xl border p-3 text-xs space-y-1 ${
                      testRes.success
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        : 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    <div className="font-semibold flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        {testRes.success ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                        {testRes.status} · {testRes.provider} / {testRes.model}
                      </span>
                      <span className="font-mono text-[11px]">
                        {testRes.totalTokens} tok · {testRes.latencyMs}ms
                      </span>
                    </div>
                    {testRes.reply && <div className="opacity-90">{testRes.reply}</div>}
                    {testRes.error && <div className="text-rose-700 dark:text-rose-300">{testRes.error}</div>}
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="text-[11px] text-slate-400 dark:text-slate-500">
                  {feature.updatedBy ? `Updated by ${feature.updatedBy}` : 'Default setup'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isTesting}
                    onClick={() => testFeature(feature.featureKey)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isTesting ? 'Testing...' : 'Test Model'}
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => saveFeature(feature.featureKey)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0b7d7c] hover:bg-[#096463] text-white text-xs font-semibold shadow-sm disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {isSaving ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
