import { AiUsageLog } from '../types';

export interface ModelPresetOption {
  id: string;
  label: string;
  freeTier?: boolean;
}

export interface ProviderPreset {
  value: string;
  label: string;
  defaultEndpoint: string;
  defaultModel: string;
  models: string[];
  modelOptions: ModelPresetOption[];
  note: string;
}

export const AI_PROVIDER_PRESETS: ProviderPreset[] = [
  {
    value: 'Gemini',
    label: 'Google Gemini (Free & Paid)',
    defaultEndpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    defaultModel: 'gemini-2.5-flash-lite',
    models: [
      'gemini-2.0-flash',
      'gemini-2.0-flash-lite',
      'gemini-2.5-flash-lite',
      'gemini-1.5-flash',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
    ],
    modelOptions: [
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash (Free)', freeTier: true },
      { id: 'gemini-2.0-flash-lite', label: 'Gemini 2.0 Flash-Lite (Free)', freeTier: true },
      { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (Free)', freeTier: true },
      { id: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash (Free)', freeTier: true },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
    ],
    note: 'Works with free Google AI Studio keys via Google’s OpenAI-compatible endpoint.',
  },
  {
    value: 'Groq',
    label: 'Groq (Qwen / Llama)',
    defaultEndpoint: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'qwen/qwen3-32b',
    models: [
      'qwen/qwen3-32b',
      'qwen-qwq-32b',
      'qwen/qwen3.8-27b',
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
    ],
    modelOptions: [
      { id: 'qwen/qwen3-32b', label: 'Qwen 3 32B', freeTier: true },
      { id: 'qwen-qwq-32b', label: 'Qwen QwQ 32B', freeTier: true },
      { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B', freeTier: true },
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', freeTier: true },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B', freeTier: true },
    ],
    note: 'Uses Groq’s fast OpenAI-compatible endpoint with Qwen and Llama models.',
  },
  {
    value: 'OpenAI',
    label: 'OpenAI',
    defaultEndpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    modelOptions: [
      { id: 'gpt-4o-mini', label: 'GPT-4o mini' },
      { id: 'gpt-4o', label: 'GPT-4o' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini' },
    ],
    note: 'Standard OpenAI Chat Completions endpoint.',
  },
  {
    value: 'Anthropic',
    label: 'Anthropic Claude',
    defaultEndpoint: 'https://api.anthropic.com/v1/messages',
    defaultModel: 'claude-3-5-sonnet-20241022',
    models: ['claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022'],
    modelOptions: [
      { id: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet' },
      { id: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku' },
    ],
    note: 'Native Anthropic Messages API (x-api-key header).',
  },
  {
    value: 'Grok',
    label: 'xAI Grok',
    defaultEndpoint: 'https://api.x.ai/v1/chat/completions',
    defaultModel: 'grok-2-latest',
    models: ['grok-2-latest', 'grok-2-mini'],
    modelOptions: [
      { id: 'grok-2-latest', label: 'Grok 2' },
      { id: 'grok-2-mini', label: 'Grok 2 mini' },
    ],
    note: 'xAI OpenAI-compatible Chat Completions endpoint.',
  },
  {
    value: 'Custom',
    label: 'Custom OpenAI-Compatible',
    defaultEndpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'custom-model',
    models: [],
    modelOptions: [],
    note: 'Works with DeepSeek, Mistral, OpenRouter, Together, or any /v1/chat/completions API.',
  },
  {
    value: 'Local',
    label: 'Local Vector Embeddings (Offline)',
    defaultEndpoint: '',
    defaultModel: 'local-semantic-embeddings',
    models: ['local-semantic-embeddings'],
    modelOptions: [
      { id: 'local-semantic-embeddings', label: 'bge-micro-v2 (384-d ONNX Vector Search)', freeTier: true },
    ],
    note: 'Runs offline 384-d ONNX vector embeddings (bge-micro-v2) locally for semantic context matching with 0 external tokens.',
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
  if (m.includes('gemini-2.0-flash') || m.includes('gemini-1.5-flash')) return { input: 0, output: 0 };
  if (m.includes('gemini-2.5-flash-lite')) return { input: 0.1, output: 0.4 };
  if (m.includes('gemini-2.5-flash')) return { input: 0.3, output: 2.5 };
  if (m.includes('gemini-2.5-pro')) return { input: 1.25, output: 10.0 };
  if (m.includes('qwen') || m.includes('llama')) return { input: 0, output: 0 };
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
