import React, { useEffect, useState } from 'react';
import {
  Activity,
  Download,
  RefreshCw,
  Trash2,
  AlertTriangle,
  Search,
  Coins,
  Zap,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { AiLogsResponse, User } from '../types';
import {
  buildAiLogsCsv,
  computeBarPercent,
  formatTokenCount,
  formatUsdCost,
} from '../utils/aiModels';

interface AiLogsViewProps {
  currentUser: User;
  onToast: (message: string, type?: 'success' | 'error') => void;
  onNavigateToModels?: () => void;
  canManageModels?: boolean;
}

const STATUS_STYLES: Record<string, string> = {
  Success: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  Local: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  Fallback: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  Error: 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

export default function AiLogsView({
  currentUser,
  onToast,
  onNavigateToModels,
  canManageModels,
}: AiLogsViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AiLogsResponse | null>(null);
  const [featureFilter, setFeatureFilter] = useState('All');
  const [providerFilter, setProviderFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [daysFilter, setDaysFilter] = useState('0');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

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
      return 'Model Logs endpoint not found (HTTP 404). Please stop, rebuild, and restart the .NET backend server.';
    }
    if (res.status === 403) {
      return 'Access denied (HTTP 403). Enable Model Logs permission in Role Management.';
    }
    const snippet = raw.trim().slice(0, 140);
    return snippet
      ? `${fallback} (HTTP ${res.status}: ${snippet})`
      : `${fallback} (HTTP ${res.status}).`;
  };

  const loadLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (featureFilter !== 'All') params.set('feature', featureFilter);
      if (providerFilter !== 'All') params.set('provider', providerFilter);
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (daysFilter !== '0') params.set('days', daysFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      params.set('limit', '250');

      const res = await fetch(`/api/ai-logs?${params.toString()}`, {
        headers: { 'X-User-Id': currentUser.id },
      });
      if (!res.ok) {
        setError(await parseErrorResponse(res, 'Could not load model usage logs'));
        return;
      }
      const json = await res.json();
      setData(json as AiLogsResponse);
    } catch {
      setError('Network error while loading model logs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [currentUser.id, featureFilter, providerFilter, statusFilter, daysFilter]);

  const handleExportCsv = () => {
    if (!data || data.logs.length === 0) {
      onToast('No logs available to export.', 'error');
      return;
    }
    const csv = buildAiLogsCsv(data.logs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-model-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Exported ${data.logs.length} log entries.`);
  };

  const handleClearLogs = async () => {
    setClearing(true);
    try {
      const res = await fetch('/api/ai-logs', {
        method: 'DELETE',
        headers: { 'X-User-Id': currentUser.id },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(json?.error || 'Failed to clear logs.', 'error');
        return;
      }
      setConfirmClear(false);
      onToast(`Cleared ${json.deleted ?? 0} log entries.`);
      await loadLogs();
    } catch {
      onToast('Network error while clearing logs.', 'error');
    } finally {
      setClearing(false);
    }
  };

  const summary = data?.summary;
  const maxFeatureTokens = Math.max(1, ...(data?.byFeature || []).map((f) => f.totalTokens));
  const maxModelTokens = Math.max(1, ...(data?.byModel || []).map((m) => m.totalTokens));
  const successRate =
    summary && summary.totalRequests > 0
      ? Math.round((summary.successCount / summary.totalRequests) * 100)
      : 0;

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0b7d7c]/10 dark:bg-teal-950/60 flex items-center justify-center text-[#0b7d7c] dark:text-teal-300">
              <Activity className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-[#262467] dark:text-white tracking-tight">Model Logs</h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Track token burn, estimated API cost, latency, and fallbacks across every AI feature.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadLogs}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          {confirmClear ? (
            <div className="inline-flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-2.5 py-1.5 rounded-xl">
              <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">Clear all?</span>
              <button
                type="button"
                disabled={clearing}
                onClick={handleClearLogs}
                className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold"
              >
                {clearing ? '...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-950/60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Logs
            </button>
          )}
          {canManageModels && onNavigateToModels && (
            <button
              type="button"
              onClick={onNavigateToModels}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#262467] hover:bg-[#1e1c54] text-white text-xs font-semibold shadow-sm"
            >
              Configure Models
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-5 text-sm text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadLogs}
            className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Total Tokens Burned</span>
            <Zap className="w-4 h-4 text-[#0b7d7c]" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1.5">
            {formatTokenCount(summary?.totalTokens || 0)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {formatTokenCount(summary?.totalPromptTokens || 0)} prompt ·{' '}
            {formatTokenCount(summary?.totalCompletionTokens || 0)} completion
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Estimated Cost</span>
            <Coins className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1.5">
            {formatUsdCost(summary?.estimatedCostUsd || 0)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Based on configured per-1M token rates
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Total Requests</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1.5">
            {summary?.totalRequests || 0}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {successRate}% healthy · {summary?.fallbackCount || 0} fallback · {summary?.errorCount || 0} error
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Avg Latency</span>
            <Clock className="w-4 h-4 text-[#262467] dark:text-indigo-300" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1.5">
            {Math.round(summary?.avgLatencyMs || 0)} ms
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Includes external calls and local checks
          </div>
        </div>
      </div>

      {/* Breakdown Bars */}
      {data && (data.byFeature.length > 0 || data.byModel.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-[#262467] dark:text-white">Token Burn by Feature</h2>
            <div className="space-y-2.5">
              {data.byFeature.map((row) => (
                <div key={row.featureKey} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {row.featureName || row.featureKey}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 font-mono">
                      {formatTokenCount(row.totalTokens)} tok · {row.requests} req · {formatUsdCost(row.estimatedCostUsd)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0b7d7c]"
                      style={{ width: `${computeBarPercent(row.totalTokens, maxFeatureTokens)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-[#262467] dark:text-white">Token Burn by Provider & Model</h2>
            <div className="space-y-2.5">
              {data.byModel.map((row) => (
                <div key={`${row.provider}-${row.model}`} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                      {row.provider} / {row.model}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 font-mono shrink-0">
                      {formatTokenCount(row.totalTokens)} tok · {formatUsdCost(row.estimatedCostUsd)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#262467] dark:bg-indigo-400"
                      style={{ width: `${computeBarPercent(row.totalTokens, maxModelTokens)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-wrap items-center gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadLogs();
          }}
          className="relative flex-1 min-w-[200px]"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search user, model, summary, or error..."
            aria-label="Search model logs"
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-800 dark:text-slate-200"
          />
        </form>

        <select
          aria-label="Filter by feature"
          value={featureFilter}
          onChange={(e) => setFeatureFilter(e.target.value)}
          className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
        >
          <option value="All">All Features</option>
          <option value="chatbot">Ask Assistant Chatbot</option>
          <option value="ats_scoring">ATS Resume Scoring</option>
          <option value="job_matching">Job Matching</option>
        </select>

        <select
          aria-label="Filter by provider"
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value)}
          className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
        >
          <option value="All">All Providers</option>
          {(data?.providers || []).map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
        >
          <option value="All">All Statuses</option>
          <option value="Success">Success</option>
          <option value="Local">Local</option>
          <option value="Fallback">Fallback</option>
          <option value="Error">Error</option>
        </select>

        <select
          aria-label="Filter by timeframe"
          value={daysFilter}
          onChange={(e) => setDaysFilter(e.target.value)}
          className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
        >
          <option value="0">All Time</option>
          <option value="1">Last 24 Hours</option>
          <option value="7">Last 7 Days</option>
          <option value="30">Last 30 Days</option>
        </select>
      </div>

      {/* Logs Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">Time</th>
                <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">Feature</th>
                <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">Provider & Model</th>
                <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">User</th>
                <th className="text-right px-3 py-3 font-semibold whitespace-nowrap">Tokens (P/C/Tot)</th>
                <th className="text-right px-3 py-3 font-semibold whitespace-nowrap">Cost</th>
                <th className="text-right px-3 py-3 font-semibold whitespace-nowrap">Latency</th>
                <th className="text-left px-3 py-3 font-semibold whitespace-nowrap">Status</th>
                <th className="text-left px-3 py-3 font-semibold min-w-[180px]">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                    Loading model logs...
                  </td>
                </tr>
              ) : !data || data.logs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center space-y-2">
                    <div className="text-slate-600 dark:text-slate-300 font-semibold">
                      No model usage logs recorded yet
                    </div>
                    <div className="text-slate-400 dark:text-slate-500">
                      Run a test from AI Models, send a message to the Ask assistant, or score a CV to start tracking tokens.
                    </div>
                  </td>
                </tr>
              ) : (
                data.logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-3 whitespace-nowrap text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">
                      {log.featureName}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="font-medium text-slate-800 dark:text-slate-200">{log.provider}</div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{log.model}</div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="text-slate-800 dark:text-slate-200">{log.userName || 'System'}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{log.userRole || ''}</div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-right font-mono text-slate-700 dark:text-slate-200">
                      {log.promptTokens}/{log.completionTokens}/
                      <span className="font-bold text-[#262467] dark:text-teal-300">{log.totalTokens}</span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-right font-mono text-slate-700 dark:text-slate-300">
                      {formatUsdCost(log.estimatedCostUsd)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-right font-mono text-slate-500 dark:text-slate-400">
                      {log.latencyMs} ms
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${
                          STATUS_STYLES[log.status] || STATUS_STYLES.Local
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-600 dark:text-slate-300 max-w-[240px]">
                      <div className="truncate" title={log.summary || ''}>
                        {log.summary || '—'}
                      </div>
                      {log.errorMessage && (
                        <div className="text-[11px] text-rose-600 dark:text-rose-400 truncate" title={log.errorMessage}>
                          {log.errorMessage}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
