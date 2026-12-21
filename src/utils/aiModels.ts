import { AiUsageLog } from '../types';

export interface ProviderPreset {
  value: string;
  label: string;
  defaultEndpoint: string;
  defaultModel: string;
  models: string[];
  note: string;
}

export const AI_PROVIDER_PRESETS: ProviderPreset[] = [
  {
    value: 'Gemini',
    label: 'Google Gemini',
    defaultEndpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'],
    note: 'Uses Google’s OpenAI-compatible endpoint automatically.',
  },
  {
    value: 'OpenAI',
    label: 'OpenAI',
    defaultEndpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    note: 'Standard OpenAI Chat Completions endpoint.',
  },
  {
    value: 'Anthropic',
    label: 'Anthropic Claude',
    defaultEndpoint: 'https://api.anthropic.com/v1/messages',
    defaultModel: 'claude-3-5-sonnet-20241022',
    models: ['claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022'],
    note: 'Native Anthropic Messages API (x-api-key header).',
  },
  {
    value: 'Grok',
    label: 'xAI Grok',
    defaultEndpoint: 'https://api.x.ai/v1/chat/completions',
    defaultModel: 'grok-2-latest',
    models: ['grok-2-latest', 'grok-2-mini'],
    note: 'xAI OpenAI-compatible Chat Completions endpoint.',
  },
  {
    value: 'Custom',
    label: 'Custom OpenAI-Compatible',
    defaultEndpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'custom-model',
    models: [],
    note: 'Works with DeepSeek, Mistral, OpenRouter, Together, or any /v1/chat/completions API.',
  },
  {
    value: 'Local',
    label: 'Local Matcher (Offline)',
    defaultEndpoint: '',
    defaultModel: 'local-keyword-matcher',
    models: ['local-keyword-matcher'],
    note: 'No external API calls or paid tokens used.',
  },
];

export function getProviderPreset(provider: string): ProviderPreset {
  return (
    AI_PROVIDER_PRESETS.find((p) => p.value.toLowerCase() === String(provider || '').toLowerCase()) ||
    AI_PROVIDER_PRESETS[0]
  );
}

export function getDefaultCostsForModel(model: string): { input: number; output: number } {
  const m = String(model || '').toLowerCase();
  if (m.includes('gemini-2.5-flash-lite')) return { input: 0.1, output: 0.4 };
  if (m.includes('gemini-2.5-flash')) return { input: 0.3, output: 2.5 };
  if (m.includes('gemini-2.5-pro')) return { input: 1.25, output: 10.0 };
  if (m.includes('gpt-4o-mini')) return { input: 0.15, output: 0.6 };
  if (m.includes('gpt-4o')) return { input: 2.5, output: 10.0 };
  if (m.includes('claude')) return { input: 3.0, output: 15.0 };
  if (m.includes('grok')) return { input: 2.0, output: 10.0 };
  return { input: 0, output: 0 };
}

export function formatTokenCount(tokens: number): string {
  const n = Number(tokens) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

export function formatUsdCost(cost: number): string {
  const n = Number(cost) || 0;
  if (n === 0) return '$0.00';
  if (n < 0.01) return `$${n.toFixed(5)}`;
  return `$${n.toFixed(4)}`;
}

export function computeBarPercent(value: number, maxValue: number): number {
  if (maxValue <= 0 || value <= 0) return 0;
  return Math.min(100, Math.max(4, Math.round((value / maxValue) * 100)));
}

export function buildAiLogsCsv(logs: AiUsageLog[]): string {
  const headers = [
    'Timestamp',
    'Feature',
    'Provider',
    'Model',
    'User',
    'Role',
    'Prompt Tokens',
    'Completion Tokens',
    'Total Tokens',
    'Estimated Cost (USD)',
    'Latency (ms)',
    'Status',
    'Summary',
    'Error',
  ];
  const escape = (val: unknown) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };
  const rows = logs.map((l) =>
    [
      l.createdAt,
      l.featureName,
      l.provider,
      l.model,
      l.userName || 'System',
      l.userRole || '',
      l.promptTokens,
      l.completionTokens,
      l.totalTokens,
      l.estimatedCostUsd,
      l.latencyMs,
      l.status,
      l.summary || '',
      l.errorMessage || '',
    ]
      .map(escape)
      .join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}
