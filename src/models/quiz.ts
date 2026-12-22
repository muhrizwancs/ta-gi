export type QuizQuestionType = 'SingleChoice' | 'MultipleChoice' | 'TrueFalse';
export type QuizDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface QuizQuestion {
  id: string;
  text: string;
  type?: QuizQuestionType;
  options: string[];
  correct: number;
  correctIndices?: number[];
  marks?: number;
  difficulty?: QuizDifficulty;
  category?: string;
  explanation?: string;
  awaitingApproval?: boolean;
}

export interface Quiz {
  id: string;
  jobId: string;
  title: string;
  description?: string;
  instructions?: string;
  status?: 'Published' | 'Draft';
  durationMinutes?: number;
  passingScore: number;
  maxAttempts?: number;
  focusLossThreshold?: number;
  availableFrom?: string;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  showResultsImmediately?: boolean;
  createdAt?: string;
  attemptsCount?: number;
  questions: QuizQuestion[];
}
