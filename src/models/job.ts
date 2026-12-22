export type WorkMode = 'Onsite' | 'Hybrid' | 'Remote';

export interface Job {
  id: string;
  title: string;
  department: string;
  workMode?: WorkMode;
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
