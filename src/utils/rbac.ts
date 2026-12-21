import { Application, LearningModule, RoleDefinition, User } from '../types';

export const SUPER_ADMIN_EMAIL = 'muhrizwan@gmail.com';

export type AppTab =
  | 'home'
  | 'dashboard'
  | 'jobs'
  | 'job-management'
  | 'applications'
  | 'quizzes'
  | 'learning'
  | 'profile'
  | 'notifications'
  | 'roles'
  | 'admin'
  | 'settings'
  | 'ai-models'
  | 'ai-logs';

export const ALL_PERMISSIONS = [
  'manage_jobs',
  'review_applications',
  'issue_offers',
  'manage_users',
  'manage_quizzes',
  'manage_lms',
  'ai_settings',
  'ai_models',
  'ai_logs',
  'override_ats',
] as const;

export function isSuperAdmin(user: User | null | undefined): boolean {
  if (!user) return false;
  return (
    user.role === 'SuperAdmin' &&
    user.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL
  );
}

export function getUserPermissions(
  user: User | null | undefined,
  roles: RoleDefinition[]
): string[] {
  if (!user) return [];
  if (isSuperAdmin(user)) {
    return [...ALL_PERMISSIONS];
  }
  const matchedRole = roles.find(
    (r) => r.name.toLowerCase() === String(user.role).toLowerCase()
  );
  return matchedRole?.permissions || [];
}

export function hasPermission(
  user: User | null | undefined,
  roles: RoleDefinition[],
  permission: string
): boolean {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  return getUserPermissions(user, roles).includes(permission);
}

export function isCandidateSelectedForLms(
  user: User | null | undefined,
  applications: Application[]
): boolean {
  if (!user) return false;
  if (user.role !== 'Candidate') return true;

  const ownApps = filterApplicationsForUser(applications, user);
  return ownApps.some((app) => {
    if (app.status === 'Rejected' || app.status === 'OfferDeclined') return false;
    return (
      Boolean(app.lmsEnrolled) ||
      app.currentStep >= 10 ||
      app.status === 'ForwardedToHr' ||
      app.status === 'OfferIssued' ||
      app.status === 'OfferNegotiating' ||
      app.status === 'OnboardedEmployee'
    );
  });
}

export function canAccessLearningModule(
  mod: Pick<LearningModule, 'assignedRoles'>,
  user: User | null | undefined,
  roles: RoleDefinition[]
): boolean {
  if (!user) return false;
  if (isSuperAdmin(user) || hasPermission(user, roles, 'manage_lms')) {
    return true;
  }
  const assigned = mod.assignedRoles || [];
  if (assigned.length === 0) return true;
  return assigned.some((r) => r.toLowerCase() === String(user.role).toLowerCase());
}

export function getVisibleTabs(
  user: User | null | undefined,
  roles: RoleDefinition[],
  options?: { candidateSelectedForLms?: boolean; modules?: LearningModule[] }
): AppTab[] {
  if (!user) return [];
  const tabs: AppTab[] = ['home', 'dashboard', 'jobs', 'applications', 'profile', 'notifications'];

  const isCandidate = user.role === 'Candidate';
  const candidateSelected = Boolean(options?.candidateSelectedForLms);
  const canManageLms = hasPermission(user, roles, 'manage_lms');
  const hasAssignedModule =
    !options?.modules ||
    options.modules.length === 0 ||
    options.modules.some((m) => canAccessLearningModule(m, user, roles));

  if (isSuperAdmin(user) || canManageLms) {
    tabs.push('learning');
  } else if (isCandidate) {
    if (candidateSelected && hasAssignedModule) {
      tabs.push('learning');
    }
  } else if (hasAssignedModule) {
    tabs.push('learning');
  }

  if (hasPermission(user, roles, 'manage_jobs')) {
    tabs.push('job-management');
  }
  if (hasPermission(user, roles, 'manage_quizzes')) {
    tabs.push('quizzes');
  }
  if (hasPermission(user, roles, 'manage_users')) {
    tabs.push('roles', 'admin');
  }
  if (hasPermission(user, roles, 'ai_settings')) {
    tabs.push('settings');
  }
  if (hasPermission(user, roles, 'ai_models')) {
    tabs.push('ai-models');
  }
  if (hasPermission(user, roles, 'ai_logs')) {
    tabs.push('ai-logs');
  }
  return tabs;
}

export function filterApplicationsForUser(
  applications: Application[],
  user: User | null | undefined
): Application[] {
  if (!user) return [];
  if (user.role === 'Candidate') {
    const emailLower = user.email.trim().toLowerCase();
    return applications.filter(
      (app) =>
        app.candidateId === user.id ||
        app.candidateEmail.trim().toLowerCase() === emailLower
    );
  }
  return applications;
}

export function calculateQuizScore(
  questions: Array<{ correct: number }>,
  answers: Record<number, number>
): { score: number; passed: boolean } {
  if (!questions || questions.length === 0) {
    return { score: 0, passed: false };
  }
  let correctCount = 0;
  questions.forEach((q, idx) => {
    if (answers[idx] === q.correct) {
      correctCount += 1;
    }
  });
  const score = Math.round((correctCount / questions.length) * 100);
  return { score, passed: score >= 70 };
}
