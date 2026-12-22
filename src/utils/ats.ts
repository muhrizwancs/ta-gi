import { AtsBreakdown, NotificationItem } from '../types';

export interface AtsEvaluationResult {
  score: number;
  passed: boolean;
  status: 'AiPassed' | 'AiRejected';
  feedback: string;
  breakdown: AtsBreakdown;
}

const SEMANTIC_CONCEPT_CLUSTERS: string[][] = [
  ['kubernetes', 'k8s', 'container orchestration', 'docker', 'containers', 'helm'],
  ['ci/cd', 'continuous integration', 'continuous delivery', 'pipelines', 'devops', 'github actions', 'jenkins'],
  ['cloud', 'aws', 'azure', 'gcp', 'cloud infrastructure', 'microservices', 'distributed'],
  ['.net', '.net core', 'asp.net', 'asp.net core', 'c#', 'dotnet', 'entity framework'],
  ['sql server', 'tsql', 'mssql', 'postgresql', 'postgres', 'relational database', 'sql'],
  ['react', 'reactjs', 'typescript', 'javascript', 'frontend', 'spa', 'tailwind'],
  ['cybersecurity', 'security', 'devsecops', 'zero-trust', 'zero trust', 'iam', 'soc2', 'compliance'],
  ['product management', 'product manager', 'roadmap', 'agile', 'scrum', 'stakeholder'],
  ['ai/ml', 'machine learning', 'artificial intelligence', 'embeddings', 'llm', 'nlp', 'deep learning'],
  ['accounting', 'finance', 'audit', 'risk management', 'banking', 'fintech', 'reconciliation'],
];

function matchesConceptually(textLower: string, target: string): boolean {
  const cleanTarget = target.trim().toLowerCase();
  if (!cleanTarget) return false;
  if (textLower.includes(cleanTarget)) return true;

  for (const cluster of SEMANTIC_CONCEPT_CLUSTERS) {
    const targetInCluster = cluster.some((term) => cleanTarget === term || cleanTarget.includes(term) || term.includes(cleanTarget));
    if (targetInCluster && cluster.some((syn) => textLower.includes(syn))) {
      return true;
    }
  }
  return false;
}

export function evaluateResumeAgainstJob(
  resumeText: string,
  job: { title: string; requirements: string; skills?: string[]; minAiScore: number },
  providerLabel: string
): AtsEvaluationResult {
  const cleanResume = (resumeText || '').trim();
  const lower = cleanResume.toLowerCase();
  const minScore = Number(job.minAiScore) || 70;

  const explicitSkills = Array.isArray(job.skills)
    ? job.skills.map((s) => s.trim()).filter(Boolean)
    : [];

  if (!cleanResume) {
    return {
      score: 20,
      passed: false,
      status: 'AiRejected',
      feedback: `No readable CV text found. Minimum required ATS score is ${minScore}%. Evaluated via ${providerLabel}.`,
      breakdown: {
        skillsPct: 0,
        experiencePct: 0,
        educationPct: 0,
        relevancePct: 0,
        matchedSkills: [],
        missingSkills: explicitSkills,
        totalRequired: explicitSkills.length,
      },
    };
  }

  // Extract meaningful tokens + match exact OR contextual concept equivalents
  const skillsText = explicitSkills.join(' ');
  const rawTokens = `${job.title} ${job.requirements} ${skillsText}`
    .toLowerCase()
    .split(/[^a-z0-9.#+]+/)
    .filter(
      (w) =>
        w.length >= 2 &&
        !/^\d+\+?$/.test(w) &&
        !['and', 'the', 'with', 'for', 'years', 'experience', 'in', 'to', 'of', 'or'].includes(w)
    );

  const uniqueKeywords = Array.from(new Set(rawTokens));
  const matchedKeywords = uniqueKeywords.filter((kw) => matchesConceptually(lower, kw));
  const missingKeywords = uniqueKeywords.filter((kw) => !matchesConceptually(lower, kw));
  const matchRatio = uniqueKeywords.length > 0 ? matchedKeywords.length / uniqueKeywords.length : 0;

  const skillPool = explicitSkills.length > 0 ? explicitSkills : uniqueKeywords.slice(0, 6);
  const matchedSkills = skillPool.filter((sk) => matchesConceptually(lower, sk));
  const missingSkills = skillPool.filter((sk) => !matchesConceptually(lower, sk));
  const skillsPct = skillPool.length > 0 ? Math.round((matchedSkills.length / skillPool.length) * 100) : Math.round(matchRatio * 100);
  const hasExp = /\b(\d+\+?\s*(years?|yrs?)|senior|lead|engineer|architect|manager|built|developed|led)\b/i.test(cleanResume);
  const hasEdu = /\b(bachelor|master|phd|bs|ms|b\.s\.|m\.s\.|degree|university|computer science|engineering)\b/i.test(cleanResume);
  const experiencePct = hasExp ? Math.min(100, Math.max(55, Math.round(50 + matchRatio * 50))) : Math.round(matchRatio * 50);
  const educationPct = hasEdu ? 90 : 40;
  const relevancePct = Math.round(matchRatio * 100);

  let score = Math.round(30 + matchRatio * 65);
  if (cleanResume.length >= 120 && matchedKeywords.length >= 2) {
    score = Math.min(96, score + 8);
  }
  if (matchedKeywords.length === 0) {
    score = Math.min(score, 42);
  }

  const passed = score >= minScore;
  const feedback = passed
    ? `Matched ${matchedSkills.length} of ${skillPool.length} required skills (semantic context ${relevancePct}%). (${providerLabel})`
    : `Matched ${matchedSkills.length} of ${skillPool.length} required skills; missing key requirements (${missingSkills.slice(0, 4).join(', ') || missingKeywords.slice(0, 4).join(', ')}). (${providerLabel})`;

  return {
    score,
    passed,
    status: passed ? 'AiPassed' : 'AiRejected',
    feedback,
    breakdown: {
      skillsPct,
      experiencePct,
      educationPct,
      relevancePct,
      matchedSkills,
      missingSkills: missingSkills.length > 0 ? missingSkills : missingKeywords.slice(0, 5),
      totalRequired: skillPool.length,
    },
  };
}

export function buildNotification(
  userId: string,
  title: string,
  message: string,
  type: 'success' | 'rejected' | 'info'
): NotificationItem {
  return {
    id: 'notif-' + Date.now() + '-' + Math.floor(Math.random() * 10000),
    userId,
    title,
    message,
    type,
    read: false,
    createdAt: new Date().toISOString(),
  };
}

export function filterNotificationsForUser(
  notifications: NotificationItem[],
  userId: string | null | undefined
): NotificationItem[] {
  if (!userId) return [];
  return notifications.filter((n) => n.userId === userId);
}

export function getUnreadNotificationCount(
  notifications: NotificationItem[],
  userId: string | null | undefined
): number {
  return filterNotificationsForUser(notifications, userId).filter((n) => !n.read).length;
}

export function markUserNotificationsRead(
  notifications: NotificationItem[],
  userId: string
): NotificationItem[] {
  return notifications.map((n) => (n.userId === userId ? { ...n, read: true } : n));
}

export interface NotificationTarget {
  tab: 'applications' | 'jobs' | 'learning' | 'dashboard';
  targetType: 'interview' | 'application' | 'job' | 'offer' | 'learning' | null;
  targetId: string | null;
  focusSection: 'interviews' | null;
  label: string;
}

function extractQuotedText(text: string): string | null {
  const match = text.match(/"([^"]+)"/);
  return match?.[1]?.trim() || null;
}

export function resolveNotificationTarget(
  notification: NotificationItem,
  context: {
    applications: Array<{ id: string; jobId: string; candidateName?: string }>;
    jobs: Array<{ id: string; title: string }>;
  }
): NotificationTarget {
  const titleLower = (notification.title || '').toLowerCase();
  const msgLower = (notification.message || '').toLowerCase();
  const combined = `${titleLower} ${msgLower}`;
  const quoted = extractQuotedText(notification.message || '');

  const rawTab = (notification.actionTab || '').toLowerCase();
  const rawType = (notification.targetType || '').toLowerCase();
  const rawId = notification.targetId || null;

  // 1. Explicit job target or job-match fallback
  if (rawTab === 'jobs' || rawType === 'job' || titleLower.includes('new job match') || titleLower.includes('matching job')) {
    const matchedJob = rawId
      ? context.jobs.find((j) => j.id === rawId)
      : quoted
      ? context.jobs.find((j) => j.title.toLowerCase() === quoted.toLowerCase())
      : context.jobs.find((j) => combined.includes(j.title.toLowerCase()) && j.title.trim().length >= 3);
    return {
      tab: 'jobs',
      targetType: 'job',
      targetId: matchedJob?.id || rawId,
      focusSection: null,
      label: 'View job opening',
    };
  }

  // 2. Learning / LMS target
  if (rawTab === 'learning' || rawType === 'learning' || titleLower.includes('lms enrolled') || titleLower.includes('learning portal')) {
    return {
      tab: 'learning',
      targetType: 'learning',
      targetId: rawId,
      focusSection: null,
      label: 'Open learning portal',
    };
  }

  // 3. Interview / offer / application target
  const isInterview =
    rawType === 'interview' ||
    titleLower.includes('interview') ||
    titleLower.includes('reschedule') ||
    msgLower.includes('interview');
  const isOffer = rawType === 'offer' || titleLower.includes('offer') || titleLower.includes('onboard');

  let matchedAppId: string | null = rawId;
  if (!matchedAppId) {
    const matchedJobByQuote = quoted
      ? context.jobs.find((j) => j.title.toLowerCase() === quoted.toLowerCase())
      : undefined;
    if (matchedJobByQuote) {
      const candidates = context.applications.filter((a) => a.jobId === matchedJobByQuote.id);
      const byCandidateName = candidates.find(
        (a) => a.candidateName && msgLower.includes(a.candidateName.toLowerCase())
      );
      matchedAppId = byCandidateName?.id || candidates[0]?.id || null;
    } else if (context.applications.length === 1) {
      matchedAppId = context.applications[0].id;
    }
  }

  return {
    tab: 'applications',
    targetType: isInterview ? 'interview' : isOffer ? 'offer' : 'application',
    targetId: matchedAppId,
    focusSection: isInterview ? 'interviews' : null,
    label: isInterview ? 'Open interview' : isOffer ? 'View offer' : 'Open application',
  };
}
