export interface HistoryItem {
  step: number;
  stage?: string;
  actor?: string;
  title: string;
  timestamp: string;
}

export interface InternalNote {
  id: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface AtsBreakdown {
  skillsPct: number | null;
  experiencePct: number | null;
  educationPct: number | null;
  relevancePct: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  totalRequired: number;
}

export interface InterviewDetails {
  stage: 'TA' | 'HiringDepartment';
  status: 'Scheduled' | 'Confirmed' | 'RescheduleRequested' | 'Completed';
  mode?: 'Onsite' | 'Online';
  date: string;
  time: string;
  location: string;
  interviewer?: string;
  reviewerName?: string;
  rating?: number;
  notes?: string;
  proposedDate?: string;
  proposedTime?: string;
  candidateNote?: string;
  feedback?: string;
  recommended?: boolean;
  approved?: boolean;
  updatedAt?: string;
}

export interface OfferLetter {
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  department: string;
  employmentType?: string;
  salary: string;
  startDate: string;
  validUntil?: string;
  location: string;
  operatorName: string;
  body: string;
  additionalTerms?: string;
  issuedAt: string;
}

export interface OfferNegotiation {
  requestedSalary: string;
  note: string;
  requestedAt: string;
  status: 'Pending' | 'Reviewed';
}

export interface Application {
  id: string;
  jobId: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  currentStep: number;
  status: string;
  resumeText: string;
  cvFileName?: string | null;
  cvFileBase64?: string | null;
  aiScore: number;
  aiFeedback: string;
  aiBreakdown?: AtsBreakdown | null;
  quizScore: number | null;
  videoUrl: string | null;
  videoDurationSec?: number | null;
  videoFileName?: string | null;
  videoMimeType?: string | null;
  videoSubmissionMode?: 'record' | 'upload' | string | null;
  videoReview: { reviewerName?: string; approved?: boolean; reviewedAt?: string } | any | null;
  taInterview: InterviewDetails | any | null;
  hiringInterview: InterviewDetails | any | null;
  finalApproval?: { approvedBy: string; approvedAt: string } | null;
  forwardToHr: boolean;
  lmsEnrolled: boolean;
  offerIssued: boolean;
  offerAccepted: boolean;
  offerLetter?: OfferLetter | null;
  offerNegotiation?: OfferNegotiation | null;
  internalNotes?: InternalNote[];
  history: HistoryItem[];
  createdAt: string;
}
