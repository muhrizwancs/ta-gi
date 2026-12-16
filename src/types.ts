export type UserRole =
  | 'SuperAdmin'
  | 'TalentAcquisition'
  | 'Management'
  | 'HiringDepartment'
  | 'HR'
  | 'Candidate'
  | (string & {});

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  permissions: string[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  isActive: boolean;
  isBlocked?: boolean;
}

export interface Job {
  id: string;
  title: string;
  department: string;
  location: string;
  type: string;
  description: string;
  requirements: string;
  skills?: string[];
  salaryRange?: string;
  closingDate?: string;
  quizId?: string | null;
  minAiScore: number;
  status: string;
  createdAt: string;
}

export interface QuizQuestion {
  id: string;
  text: string;
  options: string[];
  correct: number;
}

export interface Quiz {
  id: string;
  jobId: string;
  title: string;
  passingScore: number;
  questions: QuizQuestion[];
}

export interface HistoryItem {
  step: number;
  title: string;
  timestamp: string;
}

export interface InterviewDetails {
  stage: 'TA' | 'HiringDepartment';
  status: 'Scheduled' | 'Confirmed' | 'RescheduleRequested' | 'Completed';
  date: string;
  time: string;
  location: string;
  interviewer?: string;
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
  salary: string;
  startDate: string;
  location: string;
  operatorName: string;
  body: string;
  issuedAt: string;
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
  aiScore: number;
  aiFeedback: string;
  quizScore: number | null;
  videoUrl: string | null;
  videoReview: any | null;
  taInterview: InterviewDetails | any | null;
  hiringInterview: InterviewDetails | any | null;
  forwardToHr: boolean;
  lmsEnrolled: boolean;
  offerIssued: boolean;
  offerAccepted: boolean;
  offerLetter?: OfferLetter | null;
  history: HistoryItem[];
  createdAt: string;
}

export interface LearningModule {
  id: string;
  title: string;
  description: string;
  duration: string;
  completed: boolean;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'success' | 'rejected' | 'info';
  read: boolean;
  createdAt: string;
}
