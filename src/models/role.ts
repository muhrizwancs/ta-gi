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
