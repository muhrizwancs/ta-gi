import { Application, RoleDefinition, User } from '../types';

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
  | 'settings';

export const ALL_PERMISSIONS = [
  'manage_jobs',
  'review_applications',
  'issue_offers',
  'manage_users',
  'manage_quizzes',
  'ai_settings',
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

export function getVisibleTabs(
  user: User | null | undefined,
  roles: RoleDefinition[]
): AppTab[] {
  if (!user) return [];
  const tabs: AppTab[] = ['home', 'dashboard', 'jobs', 'applications', 'learning', 'profile'];
  if (!isSuperAdmin(user)) {
    tabs.push('notifications');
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
