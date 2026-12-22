import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateResumeAgainstJob,
  buildNotification,
  filterNotificationsForUser,
  getUnreadNotificationCount,
  markUserNotificationsRead,
  resolveNotificationTarget,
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

test('evaluateResumeAgainstJob matches synonymous engineering terms semantically', () => {
  const res = evaluateResumeAgainstJob(
    'Lead DevSecOps architect with 7 years automating k8s container orchestration and continuous integration pipelines using dotnet and tsql.',
    {
      title: 'Cloud Platform Architect',
      requirements: 'Kubernetes, CI/CD, .NET Core, SQL Server',
      skills: ['Kubernetes', 'CI/CD', '.NET Core', 'SQL Server'],
      minAiScore: 70,
    },
    'Local'
  );
  assert.equal(res.passed, true);
  assert.ok(res.breakdown.matchedSkills.includes('Kubernetes'));
  assert.ok(res.breakdown.matchedSkills.includes('CI/CD'));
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

test('resolveNotificationTarget resolves explicit interview and job match notifications', () => {
  const ctx = {
    jobs: [{ id: 'job-9', title: 'Cloud Architect' }],
    applications: [{ id: 'app-9', jobId: 'job-9', candidateName: 'Sara Ali' }],
  };

  const ivNotif = {
    ...buildNotification('u2', 'Step 8: TA Interview Confirmed', 'Sara Ali confirmed attendance.', 'success'),
    actionTab: 'applications',
    targetType: 'interview',
    targetId: 'app-9',
  };
  const ivTarget = resolveNotificationTarget(ivNotif, ctx);
  assert.equal(ivTarget.tab, 'applications');
  assert.equal(ivTarget.targetType, 'interview');
  assert.equal(ivTarget.targetId, 'app-9');
  assert.equal(ivTarget.focusSection, 'interviews');

  const jobNotif = {
    ...buildNotification('u6', 'New Job Match: Cloud Architect', 'Matches your CV at 86%', 'success'),
    actionTab: 'jobs',
    targetType: 'job',
    targetId: 'job-9',
  };
  const jobTarget = resolveNotificationTarget(jobNotif, ctx);
  assert.equal(jobTarget.tab, 'jobs');
  assert.equal(jobTarget.targetType, 'job');
  assert.equal(jobTarget.targetId, 'job-9');
  assert.equal(jobTarget.focusSection, null);
});

test('resolveNotificationTarget infers legacy interview, job, and LMS notifications safely', () => {
  const ctx = {
    jobs: [{ id: 'job-1', title: 'Senior .NET Engineer' }],
    applications: [
      { id: 'app-1', jobId: 'job-1', candidateName: 'Alex Candidate' },
      { id: 'app-2', jobId: 'job-1', candidateName: 'Sara Ali' },
    ],
  };

  const legacyIv = buildNotification(
    'u2',
    'Step 8: TA Interview Scheduled',
    'Sara Ali interview for "Senior .NET Engineer" is scheduled.',
    'info'
  );
  const ivTarget = resolveNotificationTarget(legacyIv, ctx);
  assert.equal(ivTarget.tab, 'applications');
  assert.equal(ivTarget.focusSection, 'interviews');
  assert.equal(ivTarget.targetId, 'app-2');

  const legacyLms = buildNotification('u6', 'Steps 10-11: Forwarded to HR & LMS Enrolled', 'Enrolled now', 'success');
  assert.equal(resolveNotificationTarget(legacyLms, ctx).tab, 'learning');

  const legacyJob = buildNotification('u6', 'New Job Match: Senior .NET Engineer', 'Opening "Senior .NET Engineer" fits you.', 'success');
  const jobTarget = resolveNotificationTarget(legacyJob, ctx);
  assert.equal(jobTarget.tab, 'jobs');
  assert.equal(jobTarget.targetId, 'job-1');
});
