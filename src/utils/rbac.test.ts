import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSuperAdmin,
  getVisibleTabs,
  hasPermission,
  filterApplicationsForUser,
  calculateQuizScore,
} from './rbac';
import { Application, RoleDefinition, User } from '../types';

const roles: RoleDefinition[] = [
  {
    id: 'r1',
    name: 'SuperAdmin',
    description: 'Full access',
    permissions: ['manage_jobs', 'review_applications', 'issue_offers', 'manage_users', 'manage_quizzes', 'ai_settings', 'override_ats'],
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

test('candidate gets only candidate tabs including notifications and no admin/role/settings permissions', () => {
  const tabs = getVisibleTabs(candidateUser, roles);
  assert.deepEqual(tabs, ['home', 'dashboard', 'jobs', 'applications', 'learning', 'profile', 'notifications']);
  assert.equal(hasPermission(candidateUser, roles, 'manage_users'), false);
  assert.equal(hasPermission(candidateUser, roles, 'override_ats'), false);
});

test('TA manager sees job-management, quizzes, and notifications but not user/role management or AI settings', () => {
  const tabs = getVisibleTabs(taUser, roles);
  assert.deepEqual(tabs, ['home', 'dashboard', 'jobs', 'applications', 'learning', 'profile', 'notifications', 'job-management', 'quizzes']);
  assert.equal(hasPermission(taUser, roles, 'override_ats'), true);
});

test('SuperAdmin sees all admin tabs including job-management', () => {
  const tabs = getVisibleTabs(superAdminUser, roles);
  assert.deepEqual(tabs, ['home', 'dashboard', 'jobs', 'applications', 'learning', 'profile', 'job-management', 'quizzes', 'roles', 'admin', 'settings']);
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
