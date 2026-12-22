export interface LearningModule {
  id: string;
  title: string;
  description: string;
  duration: string;
  dueDate?: string | null;
  assignedRoles?: string[];
  completed: boolean;
}
