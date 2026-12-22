import type { UserRole } from './role';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  isActive: boolean;
  isBlocked?: boolean;
  phone?: string;
  headline?: string;
  bio?: string;
  cvFileName?: string | null;
  cvFileBase64?: string | null;
  cvText?: string | null;
  cvUpdatedAt?: string | null;
  hasCv?: boolean;
  assignedPermissions?: string[];
}

export interface RecommendedRole {
  jobId: string;
  title: string;
  department: string;
  location: string;
  minAiScore: number;
  score: number;
  qualified: boolean;
  feedback: string;
  matchedSkills: string[];
  missingSkills: string[];
}
