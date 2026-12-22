import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getProviderPreset,
  getDefaultCostsForModel,
  formatTokenCount,
  formatUsdCost,
  computeBarPercent,
  buildAiLogsCsv,
} from './aiModels';
import { AiUsageLog } from '../types';

test('getProviderPreset returns exact default endpoints for major providers', () => {
  assert.equal(getProviderPreset('Gemini').defaultEndpoint, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
  assert.ok(getProviderPreset('Gemini').models.includes('gemini-2.0-flash'));
  assert.ok(getProviderPreset('Gemini').models.includes('gemini-2.5-flash-lite'));
  assert.ok(getProviderPreset('Gemini').models.includes('gemini-1.5-flash'));
  assert.equal(getProviderPreset('Groq').defaultEndpoint, 'https://api.groq.com/openai/v1/chat/completions');
  assert.ok(getProviderPreset('Groq').models.includes('qwen/qwen3-32b'));
  assert.equal(getProviderPreset('Anthropic').defaultEndpoint, 'https://api.anthropic.com/v1/messages');
  assert.equal(getProviderPreset('Local').defaultEndpoint, '');
  assert.equal(getProviderPreset('Local').defaultModel, 'local-semantic-embeddings');
  assert.ok(getProviderPreset('Local').models.includes('local-semantic-embeddings'));
});

test('getDefaultCostsForModel matches known model families', () => {
  assert.deepEqual(getDefaultCostsForModel('gpt-4o-mini'), { input: 0.15, output: 0.6 });
  assert.deepEqual(getDefaultCostsForModel('gemini-2.5-flash'), { input: 0.3, output: 2.5 });
  assert.deepEqual(getDefaultCostsForModel('gemini-2.0-flash'), { input: 0, output: 0 });
  assert.deepEqual(getDefaultCostsForModel('qwen/qwen3-32b'), { input: 0, output: 0 });
  assert.deepEqual(getDefaultCostsForModel('local-semantic-embeddings'), { input: 0, output: 0 });
  assert.deepEqual(getDefaultCostsForModel('local-keyword-matcher'), { input: 0, output: 0 });
});

test('formatTokenCount and formatUsdCost format neatly', () => {
  assert.equal(formatTokenCount(420), '420');
  assert.equal(formatTokenCount(1460), '1.5K');
  assert.equal(formatTokenCount(2_500_000), '2.50M');
  assert.equal(formatUsdCost(0), '$0.00');
  assert.equal(formatUsdCost(0.00123), '$0.00123');
  assert.equal(formatUsdCost(1.23456), '$1.2346');
});

test('computeBarPercent scales safely within 0..100', () => {
  assert.equal(computeBarPercent(0, 100), 0);
  assert.equal(computeBarPercent(1, 1000), 4);
  assert.equal(computeBarPercent(50, 100), 50);
  assert.equal(computeBarPercent(200, 100), 100);
});

test('buildAiLogsCsv escapes quotes and includes token columns', () => {
  const sample: AiUsageLog[] = [
    {
      id: 'l1',
      featureKey: 'chatbot',
      featureName: 'Ask Assistant Chatbot',
      provider: 'Gemini',
      model: 'gemini-2.5-flash',
      endpointUsed: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      userName: 'Ali "Admin"',
      userRole: 'SuperAdmin',
      promptTokens: 120,
      completionTokens: 45,
      totalTokens: 165,
      estimatedCostUsd: 0.000148,
      latencyMs: 320,
      status: 'Success',
      isFallback: false,
      summary: 'Test ping',
      errorMessage: null,
      createdAt: '2026-12-21T10:00:00Z',
    },
  ];
  const csv = buildAiLogsCsv(sample);
  assert.ok(csv.includes('Prompt Tokens,Completion Tokens,Total Tokens'));
  assert.ok(csv.includes('"Ali ""Admin"""'));
  assert.ok(csv.includes('"165"'));
});
