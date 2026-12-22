export type AiProviderType =
  | 'Gemini'
  | 'Groq'
  | 'OpenAI'
  | 'Anthropic'
  | 'Grok'
  | 'Custom'
  | 'Local';

export interface AiFeatureConfig {
  featureKey: string;
  displayName: string;
  description: string;
  enabled: boolean;
  provider: AiProviderType | string;
  customProviderName: string;
  model: string;
  apiUrl: string;
  hasApiKey: boolean;
  maskedApiKey: string;
  useSharedKey: boolean;
  fallbackToLocal: boolean;
  inputCostPerMillion: number;
  outputCostPerMillion: number;
  updatedAt: string;
  updatedBy?: string | null;
}

export interface AiModelsPayload {
  sharedKeyAvailable: boolean;
  sharedProvider: string;
  sharedMaskedKey: string;
  features: AiFeatureConfig[];
}

export interface AiUsageLog {
  id: string;
  featureKey: string;
  featureName: string;
  provider: string;
  model: string;
  endpointUsed: string;
  userId?: string | null;
  userName?: string | null;
  userRole?: string | null;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
  status: 'Success' | 'Fallback' | 'Local' | 'Error' | string;
  isFallback: boolean;
  summary?: string | null;
  errorMessage?: string | null;
  createdAt: string;
}

export interface AiUsageSummary {
  totalRequests: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  successCount: number;
  fallbackCount: number;
  errorCount: number;
  avgLatencyMs: number;
}

export interface AiUsageBreakdown {
  featureKey?: string;
  featureName?: string;
  provider?: string;
  model?: string;
  requests: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface AiLogsResponse {
  summary: AiUsageSummary;
  byFeature: AiUsageBreakdown[];
  byModel: AiUsageBreakdown[];
  providers: string[];
  logs: AiUsageLog[];
}

export interface AiAccessRoleRow {
  roleId: string;
  name: string;
  isSuperAdmin: boolean;
  canAccessAiModels: boolean;
  canAccessAiLogs: boolean;
}

export interface AiAccessUserRow {
  userId: string;
  name: string;
  email: string;
  role: string;
  department: string;
  isSuperAdmin: boolean;
  canAccessAiModels: boolean;
  canAccessAiLogs: boolean;
}

export interface AiAccessPayload {
  roles: AiAccessRoleRow[];
  users: AiAccessUserRow[];
}
