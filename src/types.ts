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
  demandIds?: string[];
  googleDriveUrl?: string | null;
  seiProcessUrl?: string | null;
  ownerId: string;
  createdAt: Timestamp;
  archived?: boolean;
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
  isFlowTask?: boolean;
  flowTaskId?: string;
  flowId?: string;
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

export interface Demand {
  id: string; // "Demanda"
  contrFutPNCP?: string | null;
  unit?: string | null;
  managerCenter?: string | null;
  requester: string;
  type?: string | null;
  purpose: string;
  registrationDate: Timestamp;
  forwardDate?: Timestamp | null;
  status: string; // "Situação"
  previousStatus?: string | null;
  lastUpdateType?: 'new' | 'updated' | null;
  lastSyncId?: string | null;
  projectId?: string | null;
  projectIds?: string[] | null;
  returned?: string | null;
  etp?: string | null;
  arp?: string | null;
  trp?: string | null;
  observations?: string | null;
  googleDriveUrl?: string | null;
  seiProcessUrl?: string | null;
  purchases?: string[] | null;
  archived?: boolean | null;
  finalized?: boolean | null;
  supplyNotificationDate?: Timestamp | null;
  priority?: Priority | null;
  createdAt: Timestamp;
  updatedAt?: Timestamp | null;
}

export interface Flow {
  id: string;
  name: string;
  tagId?: string | null;
  description: string;
  ownerId: string;
  createdAt: Timestamp;
}

export interface FlowTask {
  id: string;
  flowId: string;
  title: string;
  description: string;
  startDay: number;
  endDay: number;
  tags?: string[];
  ownerId: string;
  createdAt: Timestamp;
}

export interface DepartmentTask {
  id: string;
  description: string;
  tags: string[]; // tag IDs
  completed: boolean;
  createdAt: Timestamp;
  userId: string;
  userEmail: string;
  userName?: string;
}
