import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSkillsInput,
  buildDefaultOfferLetterBody,
  buildApplicationStepProgress,
  findQuizForJob,
  isAtsQualified,
  inferWorkMode,
  inferInterviewMode,
  canCompleteInterview,
  isSameOfferCompensation,
  getEmploymentTypeOptions,
} from './workflow';
import { getApplicationStageBadge } from './datatable';
import { Application, Job, Quiz } from '../types';

const sampleJob: Job = {
  id: 'job-1',
  title: 'Senior .NET Engineer',
  department: 'Engineering',
  location: 'Remote',
  type: 'Full-time',
  description: 'Build backend services',
  requirements: 'C#, .NET, SQL Server',
  skills: ['C#', '.NET', 'SQL Server'],
  minAiScore: 70,
  status: 'Published',
  createdAt: '2026-12-16T00:00:00.000Z',
};

const sampleQuiz: Quiz = {
  id: 'quiz-1',
  jobId: 'job-1',
  title: '.NET Quiz',
  passingScore: 70,
  questions: [
    { id: 'q1', text: 'What is DI?', options: ['A', 'B', 'C', 'D'], correct: 1 },
  ],
};

function makeApp(overrides: Partial<Application>): Application {
  return {
    id: 'app-1',
    jobId: 'job-1',
    candidateId: '6',
    candidateName: 'Alex Candidate',
    candidateEmail: 'alex@example.com',
    currentStep: 4,
    status: 'AiPassed',
    resumeText: 'C# .NET SQL Server',
    cvFileName: 'alex-cv.pdf',
    aiScore: 85,
    aiFeedback: 'Passed',
    quizScore: null,
    videoUrl: null,
    videoReview: null,
    taInterview: null,
    hiringInterview: null,
    forwardToHr: false,
    lmsEnrolled: false,
    offerIssued: false,
    offerAccepted: false,
    offerLetter: null,
    history: [],
    createdAt: '2026-12-16T00:00:00.000Z',
    ...overrides,
  };
}

test('parseSkillsInput splits commas/newlines and deduplicates', () => {
  const skills = parseSkillsInput('React, TypeScript; C#, React\nSQL Server');
  assert.deepEqual(skills, ['React', 'TypeScript', 'C#', 'SQL Server']);
});

test('buildDefaultOfferLetterBody includes candidate name, job title, and operator name', () => {
  const body = buildDefaultOfferLetterBody({
    candidateName: 'Sara Khan',
    jobTitle: 'Product Manager',
    department: 'Product',
    salary: '$140,000 / yr',
    startDate: '2027-01-15',
    location: 'Hybrid',
    operatorName: 'HR Officer',
  });
  assert.ok(body.includes('Dear Sara Khan'));
  assert.ok(body.includes('Product Manager'));
  assert.ok(body.includes('$140,000 / yr'));
  assert.ok(body.includes('HR Officer'));
});

test('buildApplicationStepProgress marks Step 3 CV uploaded check and Step 4 cross on ATS rejection', () => {
  const rejectedApp = makeApp({ status: 'AiRejected', aiScore: 35, currentStep: 4 });
  const steps = buildApplicationStepProgress(rejectedApp, sampleJob);
  assert.equal(steps[2].state, 'completed');
  assert.ok(steps[2].detail.includes('alex-cv.pdf'));
  assert.equal(steps[3].state, 'rejected');
  assert.equal(steps[4].state, 'upcoming');
});

test('buildApplicationStepProgress marks interview scheduled and offer issued states accurately', () => {
  const app = makeApp({
    currentStep: 12,
    status: 'OfferIssued',
    quizScore: 100,
    videoUrl: 'video.webm',
    taInterview: { stage: 'TA', status: 'Completed', date: '2026-12-20', time: '14:00', location: 'Zoom' },
    hiringInterview: { stage: 'HiringDepartment', status: 'Completed', date: '2026-12-22', time: '11:00', location: 'HQ' },
    forwardToHr: true,
    lmsEnrolled: true,
    offerIssued: true,
    offerLetter: {
      candidateName: 'Alex Candidate',
      candidateEmail: 'alex@example.com',
      jobTitle: 'Senior .NET Engineer',
      department: 'Engineering',
      salary: '$135,000 / yr',
      startDate: '2027-01-10',
      location: 'Remote',
      operatorName: 'HR Officer',
      body: 'Offer text',
      issuedAt: '2026-12-16T00:00:00.000Z',
    },
  });
  const steps = buildApplicationStepProgress(app, sampleJob);
  assert.equal(steps[7].state, 'completed');
  assert.equal(steps[11].state, 'completed');
  assert.equal(steps[12].state, 'current');
});

test('manual ATS approval (AiPassed) with low score passes Step 4 and activates Step 5 Quiz when quiz exists', () => {
  const approvedLowScore = makeApp({ status: 'AiPassed', aiScore: 30, currentStep: 4 });
  assert.equal(isAtsQualified(approvedLowScore, sampleJob), true);
  const steps = buildApplicationStepProgress(approvedLowScore, sampleJob, sampleQuiz);
  assert.equal(steps[3].state, 'completed');
  assert.equal(steps[4].state, 'current');
});

test('findQuizForJob returns undefined when quizId is null or no quiz linked', () => {
  const noQuizJob: Job = { ...sampleJob, id: 'job-2', quizId: null };
  assert.equal(findQuizForJob(noQuizJob, [sampleQuiz]), undefined);
  assert.equal(findQuizForJob(sampleJob, [sampleQuiz])?.id, 'quiz-1');
  const unlinkedJob: Job = { ...sampleJob, id: 'job-3' };
  assert.equal(findQuizForJob(unlinkedJob, [sampleQuiz]), undefined);
});

test('QuizSkipped advances Step 5 as completed and activates Step 6 Video Submission directly', () => {
  const noQuizJob: Job = { ...sampleJob, id: 'job-2', quizId: null };
  const skippedApp = makeApp({ jobId: 'job-2', status: 'QuizSkipped', aiScore: 85, currentStep: 5 });
  const steps = buildApplicationStepProgress(skippedApp, noQuizJob, null);
  assert.equal(steps[3].state, 'completed');
  assert.equal(steps[4].state, 'completed');
  assert.ok(steps[4].detail.includes('skipped'));
  assert.equal(steps[5].state, 'current');
});

test('inferWorkMode resolves explicit workMode or falls back from location text', () => {
  assert.equal(inferWorkMode({ ...sampleJob, workMode: 'Hybrid' }), 'Hybrid');
  assert.equal(inferWorkMode({ ...sampleJob, location: 'Karachi Head Office' }), 'Onsite');
  assert.equal(inferWorkMode({ ...sampleJob, location: 'Remote' }), 'Remote');
  assert.equal(inferWorkMode({ ...sampleJob, location: 'Remote / Hybrid' }), 'Hybrid');
});

test('inferInterviewMode resolves explicit mode or falls back from location/URL', () => {
  assert.equal(inferInterviewMode({ mode: 'Online', location: 'Room 4' }), 'Online');
  assert.equal(inferInterviewMode({ location: 'https://teams.microsoft.com/meet' }), 'Online');
  assert.equal(inferInterviewMode({ location: 'Faysal House HQ, Karachi' }), 'Onsite');
});

test('OfferNegotiating stage badge and Step 12/13 progress reflect candidate negotiation cleanly', () => {
  const badge = getApplicationStageBadge('OfferNegotiating', 12);
  assert.equal(badge.label, 'Offer negotiation');
  assert.equal(badge.tone, 'amber');

  const negApp = makeApp({
    currentStep: 12,
    status: 'OfferNegotiating',
    quizScore: 95,
    videoUrl: 'v.webm',
    taInterview: { stage: 'TA', status: 'Completed', date: '2026-12-20', time: '10:00', location: 'Online', mode: 'Online' },
    hiringInterview: { stage: 'HiringDepartment', status: 'Completed', date: '2026-12-22', time: '11:00', location: 'HQ', mode: 'Onsite' },
    forwardToHr: true,
    lmsEnrolled: true,
    offerIssued: true,
    offerNegotiation: {
      requestedSalary: 'PKR 420,000 / month',
      note: 'Requesting alignment with senior market benchmark.',
      requestedAt: '2026-12-17T00:00:00.000Z',
      status: 'Pending',
    },
  });
  const steps = buildApplicationStepProgress(negApp, sampleJob);
  assert.equal(steps[11].state, 'current');
  assert.ok(steps[11].detail.includes('PKR 420,000'));
  assert.equal(steps[12].state, 'upcoming');
  assert.ok(steps[12].detail.includes('revised HR offer'));
});

test('canCompleteInterview allows completion only after candidate confirms attendance', () => {
  assert.equal(canCompleteInterview(null), false);
  assert.equal(canCompleteInterview(undefined), false);
  assert.equal(canCompleteInterview({ status: 'Scheduled' }), false);
  assert.equal(canCompleteInterview({ status: 'RescheduleRequested' }), false);
  assert.equal(canCompleteInterview({ status: 'Completed' }), false);
  assert.equal(canCompleteInterview({ status: 'Confirmed' }), true);
});

test('isSameOfferCompensation detects matching numeric or formatted counter-offers', () => {
  assert.equal(isSameOfferCompensation('$140,000 / yr', '140,000'), true);
  assert.equal(isSameOfferCompensation('$140,000 / yr', '140000'), true);
  assert.equal(isSameOfferCompensation('PKR 140,000 / month', '140,000'), true);
  assert.equal(isSameOfferCompensation('140,000', '140,000'), true);
  assert.equal(isSameOfferCompensation('$140,000 / yr', '$155,000 / yr'), false);
  assert.equal(isSameOfferCompensation('$140,000 / yr', '$140,000 / month'), false);
  assert.equal(isSameOfferCompensation('$140,000 / yr', ''), false);
});

test('getEmploymentTypeOptions parses single fixed type vs multiple dropdown options', () => {
  assert.deepEqual(getEmploymentTypeOptions('Full-time'), ['Full-time']);
  assert.deepEqual(getEmploymentTypeOptions('Full-time, Contract'), ['Full-time', 'Contract']);
  assert.deepEqual(getEmploymentTypeOptions('Part-time / Hybrid'), ['Part-time', 'Hybrid']);
  assert.deepEqual(getEmploymentTypeOptions(''), ['Full-time', 'Part-time', 'Contract', 'Internship']);
});




