import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSkillsInput,
  buildDefaultOfferLetterBody,
  buildApplicationStepProgress,
  findQuizForJob,
  isAtsQualified,
} from './workflow';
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

