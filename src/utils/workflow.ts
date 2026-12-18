import { Application, Job, Quiz } from '../types';

export type StepVisualState = 'completed' | 'rejected' | 'current' | 'upcoming';

export interface StepProgressItem {
  step: number;
  label: string;
  actor: string;
  state: StepVisualState;
  detail: string;
}

export const HIRING_STEP_LABELS: string[] = [
  'Job Opening Posted',
  'Candidates Apply & Register',
  'Resume/CV Upload',
  'AI Resume Evaluation',
  'Online Quiz',
  'Video Submission',
  'TA Department Review',
  'Interview with TA (Virtual/Physical)',
  'Interview with Hiring Department',
  'Final Approval & Forward to HR',
  'LMS Access (Pre-Onboarding)',
  'Offer Letter Extended',
  'Onboarding & Continuous Learning',
];

export const HIRING_STEP_ACTORS: string[] = [
  'Talent Acquisition Department',
  'Candidates',
  'Candidates',
  'System (AI)',
  'Candidates',
  'Management Review',
  'Talent Acquisition Department',
  'Talent Acquisition Department',
  'Hiring Department',
  'Talent Acquisition Department',
  'Talent Acquisition Department',
  'HR Department',
  'Employee (Portal & LMS)',
];

export function parseSkillsInput(raw: string): string[] {
  return Array.from(
    new Set(
      String(raw || '')
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    )
  );
}

export function findQuizForJob(job: Job | undefined | null, quizzes: Quiz[]): Quiz | undefined {
  if (!job) return undefined;
  if (job.quizId === null) return undefined;
  if (job.quizId) {
    return quizzes.find((q) => q.id === job.quizId);
  }
  return quizzes.find((q) => q.jobId === job.id);
}

export function isAtsQualified(app: Application, job?: Job): boolean {
  if (app.status === 'AiRejected') return false;
  if (app.status === 'AiPassed') return true;
  if (app.currentStep > 4) return true;
  const minAi = job?.minAiScore ?? 70;
  return app.aiScore >= minAi;
}

export function buildDefaultOfferLetterBody(params: {
  candidateName: string;
  jobTitle: string;
  department: string;
  salary: string;
  startDate: string;
  location: string;
  operatorName: string;
}): string {
  const { candidateName, jobTitle, department, salary, startDate, location, operatorName } = params;
  return [
    `Dear ${candidateName},`,
    ``,
    `We are pleased to formally offer you the position of ${jobTitle} in the ${department} department at Faysal Bank Talent Acquisition Platform.`,
    ``,
    `Key Offer Terms:`,
    `• Position: ${jobTitle}`,
    `• Department: ${department}`,
    `• Compensation: ${salary}`,
    `• Work Location: ${location}`,
    `• Proposed Start Date: ${startDate}`,
    ``,
    `Your pre-onboarding learning modules are available in the Learning Portal (LMS). Please review the terms above and select Accept Offer to complete your onboarding.`,
    ``,
    `Sincerely,`,
    `${operatorName}`,
    `Human Resources & Talent Acquisition`,
  ].join('\n');
}

export function inferWorkMode(job?: Pick<Job, 'workMode' | 'location'> | null): 'Onsite' | 'Hybrid' | 'Remote' {
  if (job?.workMode === 'Onsite' || job?.workMode === 'Hybrid' || job?.workMode === 'Remote') {
    return job.workMode;
  }
  const loc = String(job?.location || '').toLowerCase();
  if (loc.includes('hybrid')) return 'Hybrid';
  if (loc.includes('remote')) return 'Remote';
  return 'Onsite';
}

export function inferInterviewMode(iv?: { mode?: string; location?: string } | null): 'Onsite' | 'Online' {
  if (iv?.mode === 'Online' || iv?.mode === 'Onsite') return iv.mode;
  const loc = String(iv?.location || '').toLowerCase();
  if (loc.startsWith('http') || loc.includes('zoom') || loc.includes('meet') || loc.includes('teams') || loc.includes('online')) {
    return 'Online';
  }
  return 'Onsite';
}

export function canCompleteInterview(iv?: { status?: string } | null): boolean {
  return iv?.status === 'Confirmed';
}

export function extractCompensationNumbers(raw: string | undefined | null): number[] {
  const text = String(raw || '').replace(/,/g, '');
  const matches = text.match(/\d+(?:\.\d+)?/g);
  if (!matches) return [];
  return matches.map((m) => Number(m)).filter((n) => Number.isFinite(n));
}

function detectCompPeriod(raw: string | undefined | null): 'year' | 'month' | 'hour' | null {
  const lower = String(raw || '').toLowerCase();
  if (/\b(month|monthly|mo|pm)\b|\/\s*m\b/.test(lower)) return 'month';
  if (/\b(year|yearly|annual|annually|yr|pa)\b|\/\s*y\b/.test(lower)) return 'year';
  if (/\b(hour|hourly|hr)\b|\/\s*h\b/.test(lower)) return 'hour';
  return null;
}

export function isSameOfferCompensation(
  offeredSalary: string | undefined | null,
  proposedSalary: string | undefined | null
): boolean {
  const offered = String(offeredSalary || '').trim();
  const proposed = String(proposedSalary || '').trim();
  if (!offered || !proposed) return false;

  const normOffered = offered.toLowerCase().replace(/\s+/g, ' ');
  const normProposed = proposed.toLowerCase().replace(/\s+/g, ' ');
  if (normOffered === normProposed) return true;

  const offeredPeriod = detectCompPeriod(offered);
  const proposedPeriod = detectCompPeriod(proposed);
  if (offeredPeriod && proposedPeriod && offeredPeriod !== proposedPeriod) {
    return false;
  }

  const offeredNums = extractCompensationNumbers(offered);
  const proposedNums = extractCompensationNumbers(proposed);
  if (offeredNums.length === 0 || proposedNums.length === 0) {
    return false;
  }

  return (
    offeredNums.length === proposedNums.length &&
    offeredNums.every((val, idx) => Math.abs(val - proposedNums[idx]) < 0.001)
  );
}

export function getEmploymentTypeOptions(rawType: string | undefined | null): string[] {
  const parts = String(rawType || '')
    .split(/[,/|]+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  const unique = Array.from(new Set(parts));
  if (unique.length === 0) {
    return ['Full-time', 'Part-time', 'Contract', 'Internship'];
  }
  return unique;
}

export function buildApplicationStepProgress(
  app: Application,
  job?: Job,
  quiz?: Quiz | null
): StepProgressItem[] {
  const minAi = job?.minAiScore ?? 70;
  const atsQualified = isAtsQualified(app, job);
  const atsFailed = app.status === 'AiRejected' || (app.currentStep === 4 && !atsQualified);
  const quizFailed = app.status === 'QuizFailed';
  const quizAssigned =
    app.status === 'QuizSkipped'
      ? false
      : quiz !== undefined
      ? Boolean(quiz)
      : job?.quizId !== null;
  const rejected = app.status === 'Rejected' || app.status === 'OfferDeclined';

  return HIRING_STEP_LABELS.map((label, idx) => {
    const step = idx + 1;
    let state: StepVisualState = 'upcoming';
    let detail = 'Pending';

    if (step === 1) {
      state = 'completed';
      detail = job ? `${job.title} (${job.department})` : 'Published';
    } else if (step === 2) {
      state = 'completed';
      detail = `Applied on ${new Date(app.createdAt).toLocaleDateString()}`;
    } else if (step === 3) {
      state = 'completed';
      detail = app.cvFileName ? `Uploaded: ${app.cvFileName}` : 'CV text submitted';
    } else if (step === 4) {
      if (atsFailed) {
        state = 'rejected';
        detail = `ATS Rejected (${app.aiScore}% < ${minAi}%)`;
      } else if (app.currentStep >= 4 && atsQualified) {
        state = 'completed';
        detail =
          app.status === 'AiPassed' && app.aiScore < minAi
            ? `Manually Approved (${app.aiScore}%)`
            : `ATS Passed (${app.aiScore}% >= ${minAi}%)`;
      }
    } else if (step === 5) {
      if (quizFailed) {
        state = 'rejected';
        detail = `Quiz Failed (${app.quizScore ?? 0}% < 70%)`;
      } else if (app.status === 'QuizSkipped' || (!atsFailed && atsQualified && !quizAssigned)) {
        state = 'completed';
        detail = 'No quiz assigned — skipped';
      } else if (app.quizScore !== null && app.currentStep >= 5) {
        state = 'completed';
        detail = `Quiz Passed (${app.quizScore}%)`;
      } else if (!atsFailed && atsQualified && app.currentStep === 4) {
        state = 'current';
        detail = 'Ready to start quiz';
      }
    } else if (step === 6) {
      if (app.videoUrl) {
        state = 'completed';
        detail = `Submitted (${app.videoUrl})`;
      } else if (
        (app.currentStep === 5 && (app.status === 'QuizPassed' || app.status === 'QuizSkipped')) ||
        (app.currentStep === 4 && atsQualified && !quizAssigned)
      ) {
        state = 'current';
        detail = 'Ready to record video';
      }
    } else if (step === 7) {
      if (app.status === 'Rejected' && app.currentStep === 7) {
        state = 'rejected';
        detail = 'Not selected in TA review';
      } else if (app.currentStep >= 7) {
        state = 'completed';
        detail = 'TA approved';
      } else if (app.currentStep === 6 && app.videoUrl) {
        state = 'current';
        detail = 'Awaiting TA review';
      }
    } else if (step === 8) {
      const iv = app.taInterview;
      if (app.currentStep >= 8 && iv?.status === 'Completed') {
        state = 'completed';
        detail = `Completed (${iv.date || ''} ${iv.time || ''})`.trim();
      } else if (iv && iv.status === 'RescheduleRequested') {
        state = 'current';
        detail = `Reschedule requested for ${iv.proposedDate || ''} ${iv.proposedTime || ''}`.trim();
      } else if (iv && (iv.status === 'Scheduled' || iv.status === 'Confirmed')) {
        state = 'current';
        detail = `${iv.status}: ${iv.date} at ${iv.time} (${iv.location})`;
      } else if (app.currentStep >= 8) {
        state = 'completed';
        detail = 'Completed';
      } else if (app.currentStep === 7) {
        state = 'current';
        detail = 'Pending interview schedule';
      }
    } else if (step === 9) {
      const iv = app.hiringInterview;
      if (app.currentStep >= 9 && iv?.status === 'Completed') {
        state = 'completed';
        detail = `Completed (${iv.date || ''} ${iv.time || ''})`.trim();
      } else if (iv && iv.status === 'RescheduleRequested') {
        state = 'current';
        detail = `Reschedule requested for ${iv.proposedDate || ''} ${iv.proposedTime || ''}`.trim();
      } else if (iv && (iv.status === 'Scheduled' || iv.status === 'Confirmed')) {
        state = 'current';
        detail = `${iv.status}: ${iv.date} at ${iv.time} (${iv.location})`;
      } else if (app.currentStep >= 9) {
        state = 'completed';
        detail = 'Hiring dept approved';
      } else if (app.currentStep === 8 && app.taInterview?.status !== 'Scheduled' && app.taInterview?.status !== 'RescheduleRequested') {
        state = 'current';
        detail = 'Pending hiring dept schedule';
      }
    } else if (step === 10) {
      if (app.forwardToHr || app.currentStep >= 10) {
        state = 'completed';
        detail = 'Forwarded to HR';
      } else if (app.currentStep === 9 && (!app.hiringInterview || app.hiringInterview.status === 'Completed' || app.hiringInterview.approved)) {
        state = 'current';
        detail = 'Ready to forward to HR';
      }
    } else if (step === 11) {
      if (app.lmsEnrolled || app.currentStep >= 11) {
        state = 'completed';
        detail = 'Enrolled in Pre-Onboarding LMS';
      }
    } else if (step === 12) {
      if (app.status === 'OfferNegotiating') {
        state = 'current';
        detail = app.offerNegotiation
          ? `Negotiation requested (${app.offerNegotiation.requestedSalary})`
          : 'Offer negotiation requested';
      } else if (app.offerIssued) {
        state = 'completed';
        detail = app.offerLetter
          ? `Issued (${app.offerLetter.salary}) by ${app.offerLetter.operatorName}`
          : 'Offer letter issued';
      } else if (app.forwardToHr) {
        state = 'current';
        detail = 'Awaiting HR offer letter';
      }
    } else if (step === 13) {
      if (app.status === 'OfferDeclined') {
        state = 'rejected';
        detail = 'Offer declined by candidate';
      } else if (app.offerAccepted || app.currentStep === 13) {
        state = 'completed';
        detail = 'Onboarded Employee';
      } else if (app.status === 'OfferNegotiating') {
        state = 'upcoming';
        detail = 'Awaiting revised HR offer';
      } else if (app.offerIssued) {
        state = 'current';
        detail = 'Awaiting candidate response';
      }
    }

    if (rejected && state === 'upcoming') {
      detail = 'Stopped';
    }

    return { step, label, actor: HIRING_STEP_ACTORS[idx] || '', state, detail };
  });
}
