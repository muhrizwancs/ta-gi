import { NotificationItem } from '../types';

export interface AtsEvaluationResult {
  score: number;
  passed: boolean;
  status: 'AiPassed' | 'AiRejected';
  feedback: string;
}

export function evaluateResumeAgainstJob(
  resumeText: string,
  job: { title: string; requirements: string; skills?: string[]; minAiScore: number },
  providerLabel: string
): AtsEvaluationResult {
  const cleanResume = (resumeText || '').trim();
  const lower = cleanResume.toLowerCase();
  const minScore = Number(job.minAiScore) || 70;

  if (!cleanResume) {
    return {
      score: 20,
      passed: false,
      status: 'AiRejected',
      feedback: `No readable CV text found. Minimum required ATS score is ${minScore}%. Evaluated via ${providerLabel}.`,
    };
  }

  // Extract meaningful keywords from job title, requirements & skills
  const skillsText = Array.isArray(job.skills) ? job.skills.join(' ') : '';
  const rawTokens = `${job.title} ${job.requirements} ${skillsText}`
    .toLowerCase()
    .split(/[^a-z0-9.#+]+/)
    .filter((w) => w.length >= 2 && !['and', 'the', 'with', 'for', 'years', 'experience', 'in', 'to', 'of', 'or'].includes(w));

  const uniqueKeywords = Array.from(new Set(rawTokens));
  const matchedKeywords = uniqueKeywords.filter((kw) => lower.includes(kw));
  const matchRatio = uniqueKeywords.length > 0 ? matchedKeywords.length / uniqueKeywords.length : 0;

  let score = Math.round(30 + matchRatio * 65);
  if (cleanResume.length >= 120 && matchedKeywords.length >= 2) {
    score = Math.min(96, score + 8);
  }
  if (matchedKeywords.length === 0) {
    score = Math.min(score, 42);
  }

  const passed = score >= minScore;
  const feedback = passed
    ? `ATS Screening Passed (${score}% >= ${minScore}%). Matched skills: ${matchedKeywords.slice(0, 6).join(', ') || 'core profile'}. Evaluated via ${providerLabel}.`
    : `ATS Screening Rejected (${score}% < ${minScore}%). Missing key requirements from "${job.title}". Evaluated via ${providerLabel}.`;

  return {
    score,
    passed,
    status: passed ? 'AiPassed' : 'AiRejected',
    feedback,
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
