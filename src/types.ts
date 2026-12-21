export type UserRole =
  | 'SuperAdmin'
  | 'TalentAcquisition'
  | 'Management'
  | 'HiringDepartment'
  | 'HR'
  | 'Candidate'
  | (string & {});

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  permissions: string[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  isActive: boolean;
  isBlocked?: boolean;
  phone?: string;
  headline?: string;
  bio?: string;
  cvFileName?: string | null;
  cvFileBase64?: string | null;
  cvText?: string | null;
  cvUpdatedAt?: string | null;
  hasCv?: boolean;
  assignedPermissions?: string[];
}

export interface RecommendedRole {
  jobId: string;
  title: string;
  department: string;
  location: string;
  minAiScore: number;
  score: number;
  qualified: boolean;
  feedback: string;
  matchedSkills: string[];
  missingSkills: string[];
}

export type WorkMode = 'Onsite' | 'Hybrid' | 'Remote';

export interface Job {
  id: string;
  title: string;
  department: string;
  workMode?: WorkMode;
  location: string;
  type: string;
  description: string;
  requirements: string;
  skills?: string[];
  salaryRange?: string;
  closingDate?: string;
  quizId?: string | null;
  minAiScore: number;
  status: string;
  createdAt: string;
}

export type QuizQuestionType = 'SingleChoice' | 'MultipleChoice' | 'TrueFalse';
export type QuizDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface QuizQuestion {
  id: string;
  text: string;
  type?: QuizQuestionType;
  options: string[];
  correct: number;
  correctIndices?: number[];
  marks?: number;
  difficulty?: QuizDifficulty;
  category?: string;
  explanation?: string;
  awaitingApproval?: boolean;
}

export interface Quiz {
  id: string;
  jobId: string;
  title: string;
  description?: string;
  instructions?: string;
  status?: 'Published' | 'Draft';
  durationMinutes?: number;
  passingScore: number;
  maxAttempts?: number;
  focusLossThreshold?: number;
  availableFrom?: string;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  showResultsImmediately?: boolean;
  createdAt?: string;
  attemptsCount?: number;
  questions: QuizQuestion[];
}

export interface HistoryItem {
  step: number;
  stage?: string;
  actor?: string;
  title: string;
  timestamp: string;
}

export interface InternalNote {
  id: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface AtsBreakdown {
  skillsPct: number | null;
  experiencePct: number | null;
  educationPct: number | null;
  relevancePct: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  totalRequired: number;
}

export interface InterviewDetails {
  stage: 'TA' | 'HiringDepartment';
  status: 'Scheduled' | 'Confirmed' | 'RescheduleRequested' | 'Completed';
  mode?: 'Onsite' | 'Online';
  date: string;
  time: string;
  location: string;
  interviewer?: string;
  reviewerName?: string;
  rating?: number;
  notes?: string;
  proposedDate?: string;
  proposedTime?: string;
  candidateNote?: string;
  feedback?: string;
  recommended?: boolean;
  approved?: boolean;
  updatedAt?: string;
}

export interface OfferLetter {
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  department: string;
  employmentType?: string;
  salary: string;
  startDate: string;
  validUntil?: string;
  location: string;
  operatorName: string;
  body: string;
  additionalTerms?: string;
  issuedAt: string;
}

export interface OfferNegotiation {
  requestedSalary: string;
  note: string;
  requestedAt: string;
  status: 'Pending' | 'Reviewed';
}

export interface Application {
  id: string;
  jobId: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  currentStep: number;
  status: string;
  resumeText: string;
  cvFileName?: string | null;
  cvFileBase64?: string | null;
  aiScore: number;
  aiFeedback: string;
  aiBreakdown?: AtsBreakdown | null;
  quizScore: number | null;
  videoUrl: string | null;
  videoDurationSec?: number | null;
  videoFileName?: string | null;
  videoMimeType?: string | null;
  videoSubmissionMode?: 'record' | 'upload' | string | null;
  videoReview: { reviewerName?: string; approved?: boolean; reviewedAt?: string } | any | null;
  taInterview: InterviewDetails | any | null;
  hiringInterview: InterviewDetails | any | null;
  finalApproval?: { approvedBy: string; approvedAt: string } | null;
  forwardToHr: boolean;
  lmsEnrolled: boolean;
  offerIssued: boolean;
  offerAccepted: boolean;
  offerLetter?: OfferLetter | null;
  offerNegotiation?: OfferNegotiation | null;
  internalNotes?: InternalNote[];
  history: HistoryItem[];
  createdAt: string;
}

export interface LearningModule {
  id: string;
  title: string;
  description: string;
  duration: string;
  dueDate?: string | null;
  assignedRoles?: string[];
  completed: boolean;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'success' | 'rejected' | 'info';
  read: boolean;
  createdAt: string;
  actionTab?: string | null;
  targetType?: string | null;
  targetId?: string | null;
}

export type AiProviderType = 'Gemini' | 'OpenAI' | 'Anthropic' | 'Grok' | 'Custom' | 'Local';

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

