import { Timestamp } from 'firebase/firestore';

export type TagType = 'user' | 'process' | 'empty';

export interface Tag {
  id: string;
  name: string;
  color: string;
  type?: TagType;
  ownerId: string;
  createdAt: Timestamp;
}

export type Priority = 'baixa' | 'média' | 'alta';

export interface Project {
  id: string;
  name: string;
  description: string;
  priority: Priority;
  ownerId: string;
  createdAt: Timestamp;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string;
  startDate: Timestamp;
  endDate: Timestamp;
  progress: number;
  tags: string[];
  parentTaskId?: string;
  ownerId: string;
  createdAt: Timestamp;
}

export interface GanttTask extends Task {
  subtasks?: GanttTask[];
}

export interface ProjectComment {
  id: string;
  projectId: string;
  text: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  isSystem?: boolean;
  createdAt: Timestamp;
}
