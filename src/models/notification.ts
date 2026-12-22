export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'success' | 'rejected' | 'info';
  read: boolean;
  createdAt: string;
  actionTab?: string | null;
  targetType?: string | null;
  targetId?: string | null;
}
