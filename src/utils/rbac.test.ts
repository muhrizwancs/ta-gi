import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSuperAdmin,
  getVisibleTabs,
  hasPermission,
  filterApplicationsForUser,
  calculateQuizScore,
  isCandidateSelectedForLms,
  canAccessLearningModule,
} from './rbac';
import { Application, LearningModule, RoleDefinition, User } from '../types';

const roles: RoleDefinition[] = [
  {
    id: 'r1',
    name: 'SuperAdmin',
    description: 'Full access',
    permissions: ['manage_jobs', 'review_applications', 'issue_offers', 'manage_users', 'manage_quizzes', 'manage_lms', 'ai_settings', 'ai_models', 'ai_logs', 'override_ats'],
  },
  {
    id: 'r2',
    name: 'TalentAcquisition',
    description: 'TA',
    permissions: ['manage_jobs', 'review_applications', 'manage_quizzes', 'override_ats'],
  },
  {
    id: 'r6',
    name: 'Candidate',
    description: 'Candidate',
    permissions: ['take_quizzes', 'view_jobs'],
  },
];

const superAdminUser: User = {
  id: '1',
  name: 'Super Admin',
  email: 'muhrizwan@gmail.com',
  role: 'SuperAdmin',
  department: 'Executive',
  isActive: true,
};

const impersonatingUser: User = {
  id: '99',
  name: 'Fake Admin',
  email: 'someoneelse@gmail.com',
  role: 'SuperAdmin',
  department: 'Applicant',
  isActive: true,
};

const candidateUser: User = {
  id: 'user-123',
  name: 'New Candidate',
  email: 'newcandidate@example.com',
  role: 'Candidate',
  department: 'Applicant',
  isActive: true,
};

const taUser: User = {
  id: '2',
  name: 'TA Manager',
  email: 'ta@example.com',
  role: 'TalentAcquisition',
  department: 'TA',
  isActive: true,
};

test('only muhrizwan@gmail.com with SuperAdmin role is recognized as SuperAdmin', () => {
  assert.equal(isSuperAdmin(superAdminUser), true);
  assert.equal(isSuperAdmin(impersonatingUser), false);
  assert.equal(isSuperAdmin(candidateUser), false);
});

test('unselected candidate does not receive LMS tab until selected', () => {
  const unselectedTabs = getVisibleTabs(candidateUser, roles, { candidateSelectedForLms: false });
  assert.deepEqual(unselectedTabs, ['home', 'dashboard', 'jobs', 'applications', 'profile', 'notifications']);
  assert.equal(unselectedTabs.includes('learning'), false);

  const selectedTabs = getVisibleTabs(candidateUser, roles, { candidateSelectedForLms: true });
  assert.equal(selectedTabs.includes('learning'), true);
  assert.equal(hasPermission(candidateUser, roles, 'manage_users'), false);
  assert.equal(hasPermission(candidateUser, roles, 'override_ats'), false);
});

test('isCandidateSelectedForLms allows access only after final approval/selection', () => {
  const unselectedApps = [
    { id: 'a1', candidateId: 'user-123', candidateEmail: 'newcandidate@example.com', currentStep: 5, status: 'QuizPassed', lmsEnrolled: false },
    { id: 'a2', candidateId: 'user-123', candidateEmail: 'newcandidate@example.com', currentStep: 4, status: 'Rejected', lmsEnrolled: false },
  ] as Application[];
  assert.equal(isCandidateSelectedForLms(candidateUser, unselectedApps), false);

  const selectedApps = [
    { id: 'a1', candidateId: 'user-123', candidateEmail: 'newcandidate@example.com', currentStep: 11, status: 'ForwardedToHr', lmsEnrolled: true },
  ] as Application[];
  assert.equal(isCandidateSelectedForLms(candidateUser, selectedApps), true);
  assert.equal(isCandidateSelectedForLms(taUser, []), true);
});

test('canAccessLearningModule respects module role assignments and manage_lms permission', () => {
  const hrOnlyModule: LearningModule = {
    id: 'm1',
    title: 'HR Policy',
    description: 'Internal',
    duration: '20 mins',
    assignedRoles: ['HR'],
    completed: false,
  };
  assert.equal(canAccessLearningModule(hrOnlyModule, superAdminUser, roles), true);
  assert.equal(canAccessLearningModule(hrOnlyModule, taUser, roles), false);
  assert.equal(canAccessLearningModule(hrOnlyModule, candidateUser, roles), false);
});

test('TA manager sees job-management, quizzes, notifications, and learning tabs', () => {
  const tabs = getVisibleTabs(taUser, roles);
  assert.deepEqual(tabs, ['home', 'dashboard', 'jobs', 'applications', 'profile', 'notifications', 'learning', 'job-management', 'quizzes']);
  assert.equal(hasPermission(taUser, roles, 'override_ats'), true);
});

test('SuperAdmin sees all admin tabs including notifications, learning, job-management, ai-models, and ai-logs', () => {
  const tabs = getVisibleTabs(superAdminUser, roles);
  assert.deepEqual(tabs, ['home', 'dashboard', 'jobs', 'applications', 'profile', 'notifications', 'learning', 'job-management', 'quizzes', 'roles', 'admin', 'settings', 'ai-models', 'ai-logs']);
});

test('ai-models and ai-logs are hidden from non-admins unless assigned via Role Management', () => {
  const taTabs = getVisibleTabs(taUser, roles);
  assert.equal(taTabs.includes('ai-models'), false);
  assert.equal(taTabs.includes('ai-logs'), false);

  const rolesWithAiLogs: RoleDefinition[] = roles.map((r) =>
    r.name === 'TalentAcquisition'
      ? { ...r, permissions: [...r.permissions, 'ai_logs'] }
      : r
  );
  const assignedTabs = getVisibleTabs(taUser, rolesWithAiLogs);
  assert.equal(assignedTabs.includes('ai-models'), false);
  assert.equal(assignedTabs.includes('ai-logs'), true);
});

test('filterApplicationsForUser restricts Candidates to their own applications', () => {
  const apps = [
    { id: 'a1', candidateId: 'user-123', candidateEmail: 'newcandidate@example.com' },
    { id: 'a2', candidateId: '6', candidateEmail: 'other@example.com' },
  ] as Application[];
  const filtered = filterApplicationsForUser(apps, candidateUser);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'a1');
  assert.equal(filterApplicationsForUser(apps, taUser).length, 2);
});

test('calculateQuizScore computes accurate score and pass threshold', () => {
  const qs = [{ correct: 1 }, { correct: 0 }, { correct: 2 }];
  assert.deepEqual(calculateQuizScore(qs, { 0: 1, 1: 0, 2: 2 }), { score: 100, passed: true });
  assert.deepEqual(calculateQuizScore(qs, { 0: 1, 1: 1, 2: 0 }), { score: 33, passed: false });
});
