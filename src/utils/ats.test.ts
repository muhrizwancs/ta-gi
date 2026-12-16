import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateResumeAgainstJob,
  buildNotification,
  filterNotificationsForUser,
  getUnreadNotificationCount,
  markUserNotificationsRead,
} from './ats';

const sampleJob = {
  title: 'Senior .NET & React Engineer',
  requirements: '5+ years experience with C#, .NET, ASP.NET Core, React, TypeScript, SQL Server.',
  minAiScore: 70,
};

test('evaluateResumeAgainstJob passes matching technical CV', () => {
  const res = evaluateResumeAgainstJob(
    'Senior Full Stack Engineer with 6 years of experience in C#, .NET Core, ASP.NET, React, TypeScript, and SQL Server.',
    sampleJob,
    'Gemini'
  );
  assert.equal(res.passed, true);
  assert.equal(res.status, 'AiPassed');
  assert.ok(res.score >= 70);
});

test('evaluateResumeAgainstJob rejects unrelated CV below threshold', () => {
  const res = evaluateResumeAgainstJob(
    'Pastry chef with 3 years of bakery kitchen management and cake decorating experience.',
    sampleJob,
    'Gemini'
  );
  assert.equal(res.passed, false);
  assert.equal(res.status, 'AiRejected');
  assert.ok(res.score < 70);
});

test('notifications filter, unread count, and mark-read clearing work per user', () => {
  const n1 = buildNotification('u1', 'Passed', 'You passed ATS', 'success');
  const n2 = buildNotification('u2', 'Rejected', 'You were rejected', 'rejected');
  const list = [n1, n2];

  assert.equal(filterNotificationsForUser(list, 'u1').length, 1);
  assert.equal(getUnreadNotificationCount(list, 'u1'), 1);

  const cleared = markUserNotificationsRead(list, 'u1');
  assert.equal(getUnreadNotificationCount(cleared, 'u1'), 0);
  assert.equal(getUnreadNotificationCount(cleared, 'u2'), 1);
});
