import React, { useState, useEffect, useMemo } from 'react';
import { 
  MantineProvider, 
  AppShell, 
  Text, 
  Button, 
  Group, 
  ActionIcon, 
  useMantineColorScheme, 
  Box,
  Title,
  ScrollArea,
  NavLink,
  Badge,
  Stack,
  Loader,
  Center,
  Paper,
  Divider,
  Menu,
  TextInput,
  createTheme,
  Switch,
  Textarea,
  Popover,
  Modal,
  Select,
  Tooltip,
  Anchor
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { 
  IconSun, 
  IconMoonStars, 
  IconPlus, 
  IconTimeline,
  IconFolder, 
  IconDotsVertical, 
  IconEdit, 
  IconTrash,
  IconLogout,
  IconLogin,
  IconSearch,
  IconTags,
  IconChevronDown,
  IconChevronUp,
  IconTarget,
  IconLayoutDashboard,
  IconAlertCircle,
  IconCalendar,
  IconCheck,
  IconX,
  IconClipboardList,
  IconExternalLink,
  IconBug,
  IconUsers,
  IconTable,
  IconBinary,
  IconGitBranch,
  IconChartBar,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconChecks,
  IconChevronLeft,
  IconChevronRight,
  IconArrowLeft,
  IconArchive,
  IconArchiveOff,
  IconUnlink
} from '@tabler/icons-react';
import { getContrastColor, getNowTimestampSP } from './utils';
import { 
  auth, 
  db, 
  login, 
  logout, 
  handleFirestoreError, 
  OperationType,
  getColName,
  useDbEnv,
  getActiveDbEnv,
  setActiveDbEnv
} from './firebase';
import { 
  onAuthStateChanged, 
  User 
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  setDoc,
  doc, 
  Timestamp, 
  orderBy,
  deleteField,
  writeBatch,
  getDocs,
  enableNetwork
} from 'firebase/firestore';
import { Project, Task, Tag, GanttTask, ProjectComment, Demand, Flow, FlowTask, Priority } from './types';
import CustomTimeline from './components/CustomTimeline';
import GanttChart from './components/GanttChart';
import Comments from './components/Comments';
import ProjectForm from './components/ProjectForm';
import TaskForm from './components/TaskForm';
import TagManager from './components/TagManager';
import Dashboard from './components/Dashboard';
import DailyView from './components/DailyView';
import DemandManager from './components/DemandManager';
import DemandSelectorModal from './components/DemandSelectorModal';
import ConsolidatedView from './components/ConsolidatedView';
import ProjectList from './components/ProjectList';
import FlowManager from './components/FlowManager';
import FlowManagementView from './components/FlowManagementView';
import DesempenhoView from './components/DesempenhoView';
import DeptTasks from './components/DeptTasks';
import MyTasks from './components/MyTasks';
import EditProjectFlowModal from './components/EditProjectFlowModal';
import UnlinkProjectFlowModal from './components/UnlinkProjectFlowModal';
import dayjs from 'dayjs';
import 'dayjs/locale/pt-br';

dayjs.locale('pt-br');

const ALLOWED_EMAILS = [
  'muh_balhester@hotmail.com',
  'murilobalhester@usp.br',
];

const theme = createTheme({
  primaryColor: 'blue',
  defaultRadius: 0,
});

export default function App() {
  return (
    <MantineProvider theme={theme} defaultColorScheme="light">
      <MainContent />
    </MantineProvider>
  );
}

function MainContent() {
  const env = useDbEnv();
  const { colorScheme, toggleColorScheme } = useMantineColorScheme();
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [allComments, setAllComments] = useState<ProjectComment[]>([]);
  const [demands, setDemands] = useState<Demand[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectSearch, setProjectSearch] = useState('');
  const [activeView, setActiveView] = useState<'projects' | 'projects_list' | 'tags' | 'dashboard' | 'daily' | 'demands' | 'users' | 'consolidated' | 'flows' | 'flow_management' | 'desempenho' | 'dept_tasks' | 'my_tasks'>('dashboard');
  const [showCompleted, setShowCompleted] = useState(true);
  const [timelineTargetDate, setTimelineTargetDate] = useState<Date | null>(null);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [tempDescription, setTempDescription] = useState('');
  const [editingProjectDrive, setEditingProjectDrive] = useState(false);
  const [projectDriveDraft, setProjectDriveDraft] = useState('');
  const [editingProjectSei, setEditingProjectSei] = useState(false);
  const [projectSeiDraft, setProjectSeiDraft] = useState('');
  const [expandedSection, setExpandedSection] = useState<'tasks' | 'comments'>('tasks');
  const [loading, setLoading] = useState(true);
  const [resetModalOpened, setResetModalOpened] = useState(false);
  const [navbarCollapsed, setNavbarCollapsed] = useState(() => localStorage.getItem('navbarCollapsed') === 'true');

  useEffect(() => {
    localStorage.setItem('navbarCollapsed', String(navbarCollapsed));
  }, [navbarCollapsed]);

  // Connection monitoring state
  const [isDbOnline, setIsDbOnline] = useState(navigator.onLine);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [reconnectResult, setReconnectResult] = useState<'success' | 'error' | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsDbOnline(true);
    const handleOffline = () => setIsDbOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleReconnect = async () => {
    setIsReconnecting(true);
    setReconnectResult(null);
    try {
      await enableNetwork(db);
      setIsDbOnline(navigator.onLine);
      setReconnectResult('success');
    } catch (err) {
      console.error('Erro ao reconectar ao Firebase:', err);
      setReconnectResult('error');
    } finally {
      setIsReconnecting(false);
    }
  };

  // User management states
  const [authorizedUsers, setAuthorizedUsers] = useState<{ id: string; email: string; addedBy?: string; addedAt?: any }[]>([]);
  const [isDynamicAuthorized, setIsDynamicAuthorized] = useState<boolean | null>(null);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [addingUser, setAddingUser] = useState(false);
  const [userAddError, setUserAddError] = useState('');

  const isAuthorized = useMemo(() => {
    if (!user) return false;
    const email = (user.email || '').toLowerCase();
    if (ALLOWED_EMAILS.map(e => e.toLowerCase()).includes(email)) return true;
    return !!isDynamicAuthorized;
  }, [user, isDynamicAuthorized]);

  const isDebugAuthorized = useMemo(() => {
    if (!user) return false;
    const email = (user.email || '').toLowerCase();
    return email === 'muh_balhester@hotmail.com' || email === 'murilobalhester@usp.br';
  }, [user]);

  // Modals state
  const [projectModalOpened, setProjectModalOpened] = useState(false);
  const [taskModalOpened, setTaskModalOpened] = useState(false);
  const [demandSelectorOpened, setDemandSelectorOpened] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editTitlePriorityModalOpened, setEditTitlePriorityModalOpened] = useState(false);
  const [editProjTitle, setEditProjTitle] = useState('');
  const [editProjPriority, setEditProjPriority] = useState<Priority>('média');
  const [confirmDeleteProjectModalOpened, setConfirmDeleteProjectModalOpened] = useState(false);

  // Standard Workflows state
  const [flows, setFlows] = useState<Flow[]>([]);
  const [flowTasks, setFlowTasks] = useState<FlowTask[]>([]);
  const [workflowModalOpened, setWorkflowModalOpened] = useState(false);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>('');
  const [workflowStartDate, setWorkflowStartDate] = useState<Date | null>(null);
  const [editFlowModalOpened, setEditFlowModalOpened] = useState(false);
  const [unlinkFlowModalOpened, setUnlinkFlowModalOpened] = useState(false);
  const [noFlowModalOpened, setNoFlowModalOpened] = useState(false);

  // Reset description edit state when project or view changes
  useEffect(() => {
    setIsEditingDescription(false);
    setTempDescription('');
    setEditingProjectDrive(false);
    setProjectDriveDraft('');
    setEditingProjectSei(false);
    setProjectSeiDraft('');
  }, [selectedProjectId, activeView]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
      if (!u) {
        setProjects([]);
        setTasks([]);
        setAllComments([]);
        setAuthorizedUsers([]);
        setIsDynamicAuthorized(null);
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) {
      setIsDynamicAuthorized(null);
      setAuthorizedUsers([]);
      return;
    }
    const email = (user.email || '').toLowerCase();
    
    if (ALLOWED_EMAILS.map(e => e.toLowerCase()).includes(email)) {
      setIsDynamicAuthorized(true);
    }

    const unsubscribe = onSnapshot(collection(db, 'authorized_users'), (snapshot) => {
      const list = snapshot.docs.map(d => ({
        id: d.id,
        email: d.data().email || d.id,
        addedBy: d.data().addedBy,
        addedAt: d.data().addedAt
      })) as any[];
      setAuthorizedUsers(list);
      setIsDynamicAuthorized(true);
    }, (err) => {
      console.log('Skipping authorized users fetch (non-authorized user or error):', err);
      if (!ALLOWED_EMAILS.map(e => e.toLowerCase()).includes(email)) {
        setIsDynamicAuthorized(false);
      }
    });

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user || !isAuthorized) return;

    setLoading(true);
    const projectsQuery = query(
      collection(db, getColName('projects')),
      orderBy('createdAt', 'desc')
    );

    const unsubscribeProjects = onSnapshot(projectsQuery, (snapshot) => {
      const projs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project));
      setProjects(projs);
      setSelectedProjectId(current => {
        if (!current && projs.length > 0) {
          return projs[0].id;
        }
        return current;
      });
      setLoading(false);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'projects'));

    const tasksQuery = query(
      collection(db, getColName('tasks')),
      orderBy('startDate', 'asc')
    );

    const unsubscribeTasks = onSnapshot(tasksQuery, (snapshot) => {
      const tks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task));
      setTasks(tks);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'tasks'));

    const tagsQuery = query(
      collection(db, getColName('tags')),
      orderBy('createdAt', 'desc')
    );

    const unsubscribeTags = onSnapshot(tagsQuery, (snapshot) => {
      setTags(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Tag)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'tags'));

    const commentsQuery = query(
      collection(db, getColName('comments')),
      orderBy('createdAt', 'desc')
    );

    const unsubscribeComments = onSnapshot(commentsQuery, (snapshot) => {
      const comms = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProjectComment));
      setAllComments(comms);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'comments'));

    const demandsQuery = query(
      collection(db, getColName('demands')),
      orderBy('registrationDate', 'desc')
    );

    const unsubscribeDemands = onSnapshot(demandsQuery, (snapshot) => {
      setDemands(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Demand)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'demands'));

    const flowsQuery = query(
      collection(db, getColName('flows')),
      orderBy('createdAt', 'desc')
    );

    const unsubscribeFlows = onSnapshot(flowsQuery, (snapshot) => {
      setFlows(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Flow)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'flows'));

    const flowTasksQuery = query(
      collection(db, getColName('flow_tasks')),
      orderBy('startDay', 'asc')
    );

    const unsubscribeFlowTasks = onSnapshot(flowTasksQuery, (snapshot) => {
      setFlowTasks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FlowTask)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'flow_tasks'));

    return () => {
      unsubscribeProjects();
      unsubscribeTasks();
      unsubscribeTags();
      unsubscribeComments();
      unsubscribeDemands();
      unsubscribeFlows();
      unsubscribeFlowTasks();
    };
  }, [user, isAuthorized, env]);

  const filteredProjects = useMemo(() => {
    return projects.filter(p => p.name.toLowerCase().includes(projectSearch.toLowerCase()));
  }, [projects, projectSearch]);

  // Active unarchived projects in the exact order as displayed on "Meus Projetos"
  const activeProjectsList = useMemo(() => {
    return projects.filter(p => !p.archived);
  }, [projects]);

  const currentProjectNavIndex = useMemo(() => {
    if (!selectedProjectId) return -1;
    return activeProjectsList.findIndex(p => p.id === selectedProjectId);
  }, [activeProjectsList, selectedProjectId]);

  const prevProject = useMemo(() => {
    if (currentProjectNavIndex > 0) {
      return activeProjectsList[currentProjectNavIndex - 1];
    }
    return null;
  }, [activeProjectsList, currentProjectNavIndex]);

  const nextProject = useMemo(() => {
    if (currentProjectNavIndex >= 0 && currentProjectNavIndex < activeProjectsList.length - 1) {
      return activeProjectsList[currentProjectNavIndex + 1];
    }
    return null;
  }, [activeProjectsList, currentProjectNavIndex]);

  // Keyboard shortcut navigation (Alt + ArrowLeft / Alt + ArrowRight)
  useEffect(() => {
    if (activeView !== 'projects' || !selectedProjectId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      if (e.altKey && e.key === 'ArrowLeft') {
        const activeList = projects.filter(p => !p.archived);
        const idx = activeList.findIndex(p => p.id === selectedProjectId);
        if (idx > 0) {
          e.preventDefault();
          setSelectedProjectId(activeList[idx - 1].id);
        }
      } else if (e.altKey && e.key === 'ArrowRight') {
        const activeList = projects.filter(p => !p.archived);
        const idx = activeList.findIndex(p => p.id === selectedProjectId);
        if (idx >= 0 && idx < activeList.length - 1) {
          e.preventDefault();
          setSelectedProjectId(activeList[idx + 1].id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeView, selectedProjectId, projects]);

  const filteredTasks = useMemo(() => {
    if (!selectedProjectId) return [];
    const projectTasks = tasks.filter(t => t.projectId === selectedProjectId);
    
    // Sort tasks so subtasks follow their parents
    const sorted: Task[] = [];
    const parents = projectTasks.filter(t => !t.parentTaskId);
    
    parents.forEach(parent => {
      sorted.push(parent);
      const subtasks = projectTasks.filter(t => t.parentTaskId === parent.id);
      sorted.push(...subtasks);
    });

    // Add any orphaned subtasks
    const orphans = projectTasks.filter(t => t.parentTaskId && !parents.find(p => p.id === t.parentTaskId));
    sorted.push(...orphans);

    return sorted;
  }, [tasks, selectedProjectId]);

  const handleAddProject = async (data: Partial<Project>): Promise<string | undefined> => {
    if (!user) return;
    try {
      const docRef = await addDoc(collection(db, getColName('projects')), {
        ...data,
        ownerId: user.uid,
        createdAt: getNowTimestampSP()
      });

      // Update associated demands
      if (data.demandIds && data.demandIds.length > 0) {
        const batch = writeBatch(db);
        for (const demandId of data.demandIds) {
          const demandRef = doc(db, getColName('demands'), demandId.replace(/\//g, '_'));
          const curDemand = demands.find(d => d.id === demandId);
          const currentProjectIds = curDemand?.projectIds || (curDemand?.projectId ? [curDemand.projectId] : []);
          const updatedProjectIds = Array.from(new Set([...currentProjectIds, docRef.id]));
          batch.update(demandRef, { 
            projectId: docRef.id,
            projectIds: updatedProjectIds
          });
        }
        await batch.commit();
      }

      // Optimistically update projects state for instant transition
      const newProj: Project = {
        id: docRef.id,
        name: data.name || '',
        description: data.description || '',
        priority: data.priority || 'média',
        demandIds: data.demandIds || [],
        ownerId: user.uid,
        createdAt: getNowTimestampSP()
      };
      setProjects(prev => [newProj, ...prev.filter(p => p.id !== docRef.id)]);

      return docRef.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'projects');
      throw err;
    }
  };

  const handleUpdateProject = async (data: Partial<Project>, id?: string) => {
    const projectId = id || editingProject?.id || selectedProjectId;
    if (!projectId) return;
    try {
      const oldProject = projects.find(p => p.id === projectId);
      await updateDoc(doc(db, getColName('projects'), projectId), data);

      // Status change logic for demands if demandIds changed
      if (data.demandIds !== undefined && oldProject) {
        const oldDemandIds = oldProject.demandIds || [];
        const newDemandIds = data.demandIds;

        const batch = writeBatch(db);

        // Demands removed from project
        const removedIds = oldDemandIds.filter(id => !newDemandIds.includes(id));
        for (const id of removedIds) {
          const demandRef = doc(db, getColName('demands'), id.replace(/\//g, '_'));
          const curDemand = demands.find(d => d.id === id);
          const currentProjectIds = curDemand?.projectIds || (curDemand?.projectId ? [curDemand.projectId] : []);
          const remainingProjectIds = currentProjectIds.filter(pId => pId !== projectId);
          
          if (remainingProjectIds.length > 0) {
            batch.update(demandRef, {
              projectIds: remainingProjectIds,
              projectId: remainingProjectIds[0]
            });
          } else {
            batch.update(demandRef, { 
              projectId: deleteField(),
              projectIds: []
            });
          }
        }

        // Demands added to project
        const addedIds = newDemandIds.filter(id => !oldDemandIds.includes(id));
        for (const id of addedIds) {
          const demandRef = doc(db, getColName('demands'), id.replace(/\//g, '_'));
          const curDemand = demands.find(d => d.id === id);
          const currentProjectIds = curDemand?.projectIds || (curDemand?.projectId ? [curDemand.projectId] : []);
          const updatedProjectIds = Array.from(new Set([...currentProjectIds, projectId]));
          
          batch.update(demandRef, { 
            projectId: projectId,
            projectIds: updatedProjectIds
          });
        }

        await batch.commit();
      }

      setEditingProject(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${projectId}`);
    }
  };

  const handleAssociateDemandToProject = async (demandId: string, projectId: string) => {
    try {
      const batch = writeBatch(db);
      const demandRef = doc(db, getColName('demands'), demandId.replace(/\//g, '_'));

      // Add to project's demandIds without removing from existing projects
      const targetProject = projects.find(p => p.id === projectId);
      if (targetProject) {
        const targetProjectRef = doc(db, getColName('projects'), projectId);
        const currentDemandIds = targetProject.demandIds || [];
        if (!currentDemandIds.includes(demandId)) {
          batch.update(targetProjectRef, { demandIds: [...currentDemandIds, demandId] });
        }
      }

      // Update demand itself with new projectId added to projectIds
      const curDemand = demands.find(d => d.id === demandId);
      const currentProjectIds = curDemand?.projectIds || (curDemand?.projectId ? [curDemand.projectId] : []);
      const updatedProjectIds = Array.from(new Set([...currentProjectIds, projectId]));

      batch.update(demandRef, { 
        projectId: projectId,
        projectIds: updatedProjectIds
      });

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `demands/${demandId}`);
    }
  };

  const handleCreateProjectWithDemand = (demandId: string) => {
    setEditingProject({ demandIds: [demandId] } as any);
    setProjectModalOpened(true);
  };

  const handleDeleteProject = async (id: string) => {
    try {
      const batch = writeBatch(db);
      
      // Unlink demands associated with this project without breaking other associations
      const proj = projects.find(p => p.id === id);
      const affectedDemandIds = new Set<string>();
      if (proj && proj.demandIds) {
        proj.demandIds.forEach(dId => affectedDemandIds.add(dId));
      }
      demands.filter(d => d.projectId === id || (d.projectIds && d.projectIds.includes(id))).forEach(d => affectedDemandIds.add(d.id));

      for (const dId of affectedDemandIds) {
        const demandRef = doc(db, getColName('demands'), dId.replace(/\//g, '_'));
        const curDemand = demands.find(d => d.id === dId);
        const currentProjectIds = curDemand?.projectIds || (curDemand?.projectId ? [curDemand.projectId] : []);
        const remainingProjectIds = currentProjectIds.filter(pId => pId !== id);

        if (remainingProjectIds.length > 0) {
          batch.update(demandRef, { 
            projectIds: remainingProjectIds,
            projectId: remainingProjectIds[0]
          });
        } else {
          batch.update(demandRef, { 
            projectId: deleteField(),
            projectIds: []
          });
        }
      }

      // Delete the project document
      const projectRef = doc(db, getColName('projects'), id);
      batch.delete(projectRef);

      await batch.commit();

      if (selectedProjectId === id) setSelectedProjectId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${id}`);
    }
  };

  const handleResetAllData = async () => {
    try {
      setLoading(true);
      const collectionsToClear = ['demands', 'projects', 'tasks', 'tags', 'comments'].map(getColName);
      
      for (const colName of collectionsToClear) {
        const querySnapshot = await getDocs(collection(db, colName));
        const chunks: any[] = [];
        let curBatch = writeBatch(db);
        let count = 0;
        
        for (const docSnap of querySnapshot.docs) {
          curBatch.delete(docSnap.ref);
          count++;
          if (count === 500) {
            chunks.push(curBatch);
            curBatch = writeBatch(db);
            count = 0;
          }
        }
        if (count > 0) {
          chunks.push(curBatch);
        }
        
        for (const batch of chunks) {
          await batch.commit();
        }
      }
      
      setSelectedProjectId(null);
      setResetModalOpened(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'all_collections');
    } finally {
      setLoading(false);
    }
  };

  const handleAddAuthorizedUser = async () => {
    if (!newUserEmail.trim() || !user) return;
    const cleanEmail = newUserEmail.toLowerCase().trim();
    
    if (!cleanEmail.includes('@') || cleanEmail.length < 5) {
      setUserAddError('Por favor, informe um endereço de e-mail válido.');
      return;
    }

    setAddingUser(true);
    setUserAddError('');
    try {
      await setDoc(doc(db, 'authorized_users', cleanEmail), {
        email: cleanEmail,
        addedBy: user.email || user.uid,
        addedAt: getNowTimestampSP()
      });
      setNewUserEmail('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `authorized_users/${cleanEmail}`);
    } finally {
      setAddingUser(false);
    }
  };

  const handleRemoveAuthorizedUser = async (emailId: string) => {
    try {
      await deleteDoc(doc(db, 'authorized_users', emailId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `authorized_users/${emailId}`);
    }
  };

  const handleAddTask = async (data: Partial<Task>) => {
    if (!user) return;
    try {
      const { id, ...cleanData } = data;
      // Remove any other key that might have an undefined or null value to avoid Firestore errors
      const sanitizedData = Object.fromEntries(
        Object.entries(cleanData).filter(([_, v]) => v !== undefined && v !== null)
      );
      await addDoc(collection(db, getColName('tasks')), {
        ...sanitizedData,
        ownerId: user.uid,
        createdAt: getNowTimestampSP()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'tasks');
    }
  };

  const handleUpdateTask = async (data: Partial<Task> & { id?: string }) => {
    const taskId = data.id || editingTask?.id;
    if (!taskId) return;
    try {
      const { id, ...updateData } = data;
      
      // If progress is being updated, check if we need to add a system comment
      if (updateData.progress !== undefined) {
        const oldTask = tasks.find(t => t.id === taskId);
        if (oldTask && oldTask.progress !== updateData.progress) {
          const isNowCompleted = updateData.progress === 100;
          await addDoc(collection(db, getColName('comments')), {
            projectId: oldTask.projectId,
            text: `Tarefa "${oldTask.title}" marcada como ${isNowCompleted ? 'CONCLUÍDA' : 'PENDENTE'}.`,
            userId: user?.uid,
            userName: 'Sistema',
            isSystem: true,
            createdAt: getNowTimestampSP()
          });
        }
      }

      await updateDoc(doc(db, getColName('tasks'), taskId), updateData);
      setEditingTask(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
    }
  };

  const handleDeleteTask = async (id: string) => {
    try {
      await deleteDoc(doc(db, getColName('tasks'), id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tasks/${id}`);
    }
  };

  const handleBindWorkflow = async () => {
    if (!user || !selectedProjectId || !selectedWorkflowId || !workflowStartDate) return;
    try {
      const selectedFlow = flows.find(f => f.id === selectedWorkflowId);
      if (!selectedFlow) return;

      const tasksToCreate = flowTasks.filter(t => t.flowId === selectedWorkflowId);
      if (tasksToCreate.length === 0) {
        setWorkflowModalOpened(false);
        setSelectedWorkflowId('');
        setWorkflowStartDate(null);
        return;
      }

      const d1 = dayjs(workflowStartDate).startOf('day');

      for (const fTask of tasksToCreate) {
        const tStart = d1.add(fTask.startDay - 1, 'day');
        const tEnd = d1.add(fTask.endDay - 1, 'day').endOf('day');

        await addDoc(collection(db, getColName('tasks')), {
          projectId: selectedProjectId,
          title: fTask.title,
          description: fTask.description || '',
          startDate: Timestamp.fromDate(tStart.toDate()),
          endDate: Timestamp.fromDate(tEnd.toDate()),
          progress: 0,
          tags: [],
          isFlowTask: true,
          flowTaskId: fTask.id,
          flowId: selectedWorkflowId,
          ownerId: user.uid,
          createdAt: getNowTimestampSP()
        });
      }

      setWorkflowModalOpened(false);
      setSelectedWorkflowId('');
      setWorkflowStartDate(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'tasks');
    }
  };

  const handleSaveEditFlow = async (updatedTasks: { id: string; startDate: Date; endDate: Date }[]) => {
    if (!user || updatedTasks.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const item of updatedTasks) {
        const taskRef = doc(db, getColName('tasks'), item.id);
        batch.update(taskRef, {
          startDate: Timestamp.fromDate(item.startDate),
          endDate: Timestamp.fromDate(item.endDate)
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'tasks');
    }
  };

  const handleUnlinkFlow = async () => {
    if (!user || !selectedProjectId) return;
    try {
      const linked = tasks.filter(t => t.projectId === selectedProjectId && (Boolean(t.isFlowTask) || Boolean(t.flowId) || Boolean(t.flowTaskId)));
      if (linked.length === 0) return;

      const batch = writeBatch(db);
      for (const t of linked) {
        const taskRef = doc(db, getColName('tasks'), t.id);
        const isCompleted = t.progress === 100;

        if (isCompleted) {
          // Manter como tarefa padrão (remover vínculo de fluxo)
          batch.update(taskRef, {
            isFlowTask: false,
            flowId: deleteField(),
            flowTaskId: deleteField()
          });
        } else {
          // Excluir tarefas pendentes
          batch.delete(taskRef);
        }
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'tasks');
    }
  };

  if (!isAuthReady) {
    return (
      <Center style={{ height: '100vh' }}>
        <Loader size="xl" />
      </Center>
    );
  }

  if (!user) {
    return (
      <Center style={{ height: '100vh', flexDirection: 'column' }}>
        <Title order={1} mb="xl">Atividades</Title>
        <Paper p="xl" shadow="md" withBorder>
          <Text size="lg" mb="md">Por favor, faça login para gerenciar suas tarefas</Text>
          <Button leftSection={<IconLogin size={18} />} onClick={login} fullWidth>
            Entrar com Google
          </Button>
        </Paper>
      </Center>
    );
  }

  if (!isAuthorized) {
    return (
      <Center style={{ height: '100vh', flexDirection: 'column' }}>
        <Title order={1} mb="xl" c="red">Acesso Restrito</Title>
        <Paper p="xl" shadow="md" withBorder style={{ maxWidth: 450 }}>
          <Stack align="center" gap="md">
            <IconAlertCircle size={48} color="red" />
            <Text size="lg" ta="center" fw={500}>
              Desculpe, o e-mail <b>{user.email}</b> não está na lista de usuários autorizados.
            </Text>
            <Text size="sm" c="dimmed" ta="center">
              Entre em contato com o administrador para solicitar acesso.
            </Text>
            <Button variant="outline" color="gray" fullWidth onClick={() => auth.signOut()} mt="md">
              Sair e entrar com outra conta
            </Button>
          </Stack>
        </Paper>
      </Center>
    );
  }

  const renderNavButton = (
    label: string,
    icon: React.ReactNode,
    active: boolean,
    onClick: () => void
  ) => {
    const navLink = (
      <NavLink
        label={navbarCollapsed ? "" : label}
        leftSection={icon}
        active={active}
        onClick={onClick}
        radius={0}
        styles={navbarCollapsed ? {
          root: {
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            width: '100%',
            height: 40,
            padding: 0,
          },
          section: {
            margin: 0,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
          },
          body: {
            display: 'none',
          }
        } : undefined}
      />
    );

    if (navbarCollapsed) {
      return (
        <Tooltip label={label} position="right" withArrow offset={15} radius={0} key={label}>
          {navLink}
        </Tooltip>
      );
    }

    return navLink;
  };

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{ width: navbarCollapsed ? 70 : 300, breakpoint: 'sm' }}
      padding="md"
    >
      <AppShell.Header p="xs">
        <Group justify="space-between" h="100%">
          <Group gap="xs">
            <IconTimeline size={28} color="#228be6" />
            <Title order={3}>Atividades</Title>
            <Anchor
              href="https://jealous-nylon-208.notion.site/1ff42a3c5fad80feba60cd7bf8fbf6b4?v=1ff42a3c5fad806aa361000c85ddeec7&source=copy_link"
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              fw={600}
              c="blue"
              underline="hover"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              ml="xs"
            >
              Wiki
              <IconExternalLink size={14} />
            </Anchor>
            {env === 'test' && (
              <Badge 
                color="red" 
                variant="filled" 
                size="lg" 
                radius="sm"
                px="md"
                style={{
                  fontWeight: 900,
                  fontSize: '11px',
                  boxShadow: '0 0 12px #e03131',
                  border: '1px solid #ffc9c9',
                  animation: 'pulse 2s infinite'
                }}
              >
                TESTE ATIVO (DATABASE ISOLADA)
              </Badge>
            )}
          </Group>

          <Group gap="sm" style={{ flex: 1, maxWidth: 500, margin: '0 20px' }}>
            <TextInput
              placeholder="Buscar projetos..."
              leftSection={<IconSearch size={14} />}
              value={projectSearch}
              onChange={(e) => {
                setProjectSearch(e.currentTarget.value);
                if (activeView !== 'projects_list') {
                  setActiveView('projects_list');
                  setSelectedProjectId(null);
                }
              }}
              radius={0}
              size="sm"
              style={{ flex: 1 }}
            />
            <Button 
              leftSection={<IconPlus size={16} />} 
              onClick={() => { setEditingProject(null); setProjectModalOpened(true); }} 
              radius={0}
              size="sm"
            >
              Criar Projeto
            </Button>
          </Group>

          <Group gap="xs">
            {isDebugAuthorized && (
              <Popover width={280} position="bottom-end" withArrow shadow="md">
                <Popover.Target>
                  <ActionIcon variant="outline" color="red" title="Opções de depuração">
                    <IconBug size={18} />
                  </ActionIcon>
                </Popover.Target>
                <Popover.Dropdown p="xs">
                  <Stack gap="xs">
                    <Text size="xs" fw={700} c="red" ta="center">CONTEÚDO DE DEPURAÇÃO</Text>
                    <Divider />
                    
                    <Box py={4}>
                      <Switch
                        label={
                          <Box>
                            <Text size="xs" fw={600}>Ambiente de Banco de Dados</Text>
                            <Text size="10px" c="dimmed">
                              Ativo: {env === 'test' ? 'TESTE (Isolado)' : 'PRODUÇÃO'}
                            </Text>
                          </Box>
                        }
                        checked={env === 'test'}
                        onChange={(event) => setActiveDbEnv(event.currentTarget.checked ? 'test' : 'production')}
                        color="red"
                        size="md"
                      />
                    </Box>
                    
                    <Divider />

                    <Box py={4}>
                      <Text size="xs" fw={600} mb={6}>Conexão com Firebase</Text>
                      <Group gap="xs" justify="space-between" align="center">
                        <Group gap={6}>
                          <Box 
                            style={{ 
                              width: 8, 
                              height: 8, 
                              borderRadius: '50%', 
                              backgroundColor: isDbOnline ? '#40c057' : '#fa5252' 
                            }} 
                          />
                          <Text size="xs" c={isDbOnline ? 'green' : 'red'} fw={500}>
                            {isDbOnline ? 'Conectado (Online)' : 'Desconectado'}
                          </Text>
                        </Group>
                        <Button 
                          variant="light" 
                          color="green" 
                          size="compact-xs" 
                          radius={0}
                          loading={isReconnecting}
                          onClick={handleReconnect}
                        >
                          Reconectar
                        </Button>
                      </Group>
                      {reconnectResult === 'success' && (
                        <Text size="10px" c="green" mt={4} ta="center">
                          Conexão restabelecida!
                        </Text>
                      )}
                      {reconnectResult === 'error' && (
                        <Text size="10px" c="red" mt={4} ta="center">
                          Falha ao reconectar.
                        </Text>
                      )}
                    </Box>
                    
                    <Divider />

                    <Button 
                      variant="light"
                      color="blue"
                      size="xs" 
                      radius={0}
                      leftSection={<IconUsers size={14} />}
                      onClick={() => {
                        setActiveView('users');
                        setSelectedProjectId(null);
                      }}
                    >
                      Gerenciar Usuários
                    </Button>
                    <Button 
                      color="red" 
                      size="xs" 
                      radius={0}
                      onClick={() => setResetModalOpened(true)}
                    >
                      Reiniciar Dados do App
                    </Button>
                  </Stack>
                </Popover.Dropdown>
              </Popover>
            )}
            <ActionIcon variant="outline" color={colorScheme === 'dark' ? 'yellow' : 'blue'} onClick={() => toggleColorScheme()} title="Toggle color scheme">
              {colorScheme === 'dark' ? <IconSun size={18} /> : <IconMoonStars size={18} />}
            </ActionIcon>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="xs" style={{ transition: 'width 0.2s ease', overflow: 'hidden' }}>
        <AppShell.Section>
          <Group justify={navbarCollapsed ? 'center' : 'flex-end'} mb="xs" h={30}>
            <ActionIcon 
              variant="subtle" 
              color="gray" 
              onClick={() => setNavbarCollapsed(!navbarCollapsed)}
              title={navbarCollapsed ? "Expandir menu" : "Recolher menu"}
              size="md"
            >
              {navbarCollapsed ? <IconLayoutSidebarLeftExpand size={18} /> : <IconLayoutSidebarLeftCollapse size={18} />}
            </ActionIcon>
          </Group>
        </AppShell.Section>

        <AppShell.Section grow component={ScrollArea}>
          <Stack gap="xs">
            {renderNavButton("Dashboard", <IconLayoutDashboard size={18} />, activeView === 'dashboard', () => setActiveView('dashboard'))}
            {renderNavButton("Minhas Tarefas", <IconClipboardList size={18} />, activeView === 'my_tasks', () => {
              setActiveView('my_tasks');
              setSelectedProjectId(null);
            })}
            {renderNavButton("Tarefas do Departamento", <IconChecks size={18} />, activeView === 'dept_tasks', () => setActiveView('dept_tasks'))}
            {renderNavButton("Visão Diária", <IconCalendar size={18} />, activeView === 'daily', () => setActiveView('daily'))}
            {renderNavButton("Projetos", <IconFolder size={18} />, activeView === 'projects_list' || (activeView === 'projects' && !selectedProjectId), () => {
              setActiveView('projects_list');
              setSelectedProjectId(null);
            })}
            {renderNavButton("Visão Consolidada", <IconTable size={18} />, activeView === 'consolidated', () => {
              setActiveView('consolidated');
              setSelectedProjectId(null);
            })}
            {renderNavButton("Gestor de Demandas", <IconClipboardList size={18} />, activeView === 'demands', () => {
              setActiveView('demands');
              setSelectedProjectId(null);
            })}
            {renderNavButton("Desempenho", <IconChartBar size={18} />, activeView === 'desempenho', () => {
              setActiveView('desempenho');
              setSelectedProjectId(null);
            })}
            {renderNavButton("Fluxos de Trabalho", <IconBinary size={18} />, activeView === 'flows', () => {
              setActiveView('flows');
              setSelectedProjectId(null);
            })}
            {renderNavButton("Gerenciamento de Fluxos", <IconGitBranch size={18} />, activeView === 'flow_management', () => {
              setActiveView('flow_management');
              setSelectedProjectId(null);
            })}
            {renderNavButton("Etiquetas", <IconTags size={18} />, activeView === 'tags', () => setActiveView('tags'))}
          </Stack>
        </AppShell.Section>

        <AppShell.Section>
          <Divider my="sm" />
          {navbarCollapsed ? (
            <Center pb="xs">
              <Tooltip label="Sair" position="right" withArrow offset={15} radius={0}>
                <ActionIcon variant="subtle" color="red" onClick={logout} size="md">
                  <IconLogout size={16} />
                </ActionIcon>
              </Tooltip>
            </Center>
          ) : (
            <Group justify="space-between" px="xs" pb="xs" style={{ overflow: 'hidden', flexWrap: 'nowrap' }}>
              <Text 
                size="xs" 
                c="dimmed" 
                style={{ 
                  overflow: 'hidden', 
                  textOverflow: 'ellipsis', 
                  whiteSpace: 'nowrap', 
                  maxWidth: '180px' 
                }}
                title={user.email || undefined}
              >
                {user.email}
              </Text>
              <ActionIcon variant="subtle" color="red" onClick={logout} title="Sair">
                <IconLogout size={16} />
              </ActionIcon>
            </Group>
          )}
        </AppShell.Section>
      </AppShell.Navbar>

      <AppShell.Main style={{ height: '100vh', maxHeight: '100vh', boxSizing: 'border-box', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {loading ? (
          <Center h="100%">
            <Loader />
          </Center>
        ) : activeView === 'dashboard' ? (
          <Box style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
            <Dashboard 
              projects={projects} 
              tasks={tasks} 
              comments={allComments}
              onTaskClick={(task) => { setEditingTask(task); setTaskModalOpened(true); }}
              onProjectClick={(projectId) => { setSelectedProjectId(projectId); setActiveView('projects'); }}
              userId={user.uid}
            />
          </Box>
        ) : activeView === 'my_tasks' ? (
          <Box style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
            <MyTasks 
              user={user}
              projects={projects}
              tasks={tasks}
              tags={tags}
              onTaskClick={(task) => { setEditingTask(task); setTaskModalOpened(true); }}
              onProjectClick={(projectId) => { setSelectedProjectId(projectId); setActiveView('projects'); }}
            />
          </Box>
        ) : activeView === 'dept_tasks' ? (
          <Box style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'auto' }}>
            <DeptTasks user={user} />
          </Box>
        ) : activeView === 'projects_list' ? (
          <Box style={{ flex: 1, overflow: 'auto' }} p="md">
            <ProjectList 
              projects={projects}
              tasks={tasks}
              onSelectProject={(projectId) => {
                setSelectedProjectId(projectId);
                setActiveView('projects');
              }}
              onEditProject={(project) => {
                setEditingProject(project);
                setProjectModalOpened(true);
              }}
              onDeleteProject={handleDeleteProject}
              searchTerm={projectSearch}
            />
          </Box>
        ) : activeView === 'demands' ? (
          <Box style={{ flex: 1, overflow: 'hidden' }} p="md">
            <DemandManager 
              onNavigateToProject={(id) => {
                setSelectedProjectId(id);
                setActiveView('projects');
              }}
              projects={projects}
              onAssociateDemandToProject={handleAssociateDemandToProject}
              onCreateProjectWithDemand={handleCreateProjectWithDemand}
            />
          </Box>
        ) : activeView === 'tags' ? (
          <Box style={{ flex: 1, overflow: 'auto' }}>
            <TagManager user={user} />
          </Box>
        ) : activeView === 'daily' ? (
          <Box style={{ flex: 1, overflow: 'auto' }} p="md">
            <DailyView 
              tasks={tasks} 
              projects={projects} 
              comments={allComments}
              tags={tags}
            />
          </Box>
        ) : activeView === 'consolidated' ? (
          <Box style={{ flex: 1, overflow: 'hidden' }} p="md">
            <ConsolidatedView
              projects={projects}
              demands={demands}
              tasks={tasks}
              comments={allComments}
              tags={tags}
              onOpenProject={(projectId) => {
                setSelectedProjectId(projectId);
                setActiveView('projects');
              }}
            />
          </Box>
        ) : activeView === 'flows' ? (
          <Box style={{ flex: 1, overflow: 'hidden' }} p="md">
            <FlowManager user={user} />
          </Box>
        ) : activeView === 'flow_management' ? (
          <Box style={{ flex: 1, overflow: 'hidden' }} p="md">
            <FlowManagementView
              projects={projects}
              tasks={tasks}
              tags={tags}
              flows={flows}
              onTaskClick={(task) => { setEditingTask(task); setTaskModalOpened(true); }}
              onProjectClick={(projectId) => {
                setSelectedProjectId(projectId);
                setActiveView('projects');
              }}
            />
          </Box>
        ) : activeView === 'desempenho' ? (
          <Box style={{ flex: 1, overflow: 'hidden' }} p="md">
            <DesempenhoView demands={demands} projects={projects} tasks={tasks} flows={flows} tags={tags} />
          </Box>
        ) : activeView === 'users' ? (
          <Box style={{ flex: 1, overflow: 'auto' }} p="md">
            <Paper shadow="sm" withBorder p="lg" radius={0} style={{ maxWidth: '800px', margin: '20px auto' }}>
              <Title order={2} mb="xs">Usuários Autorizados</Title>
              <Text size="sm" c="dimmed" mb="lg">
                Gerencie quem pode acessar e alterar as informações deste aplicativo. Os novos usuários receberão acesso total para criar e editar tarefas, projetos e demandas ao fazer login com o Google.
              </Text>

              <Divider my="md" />

              <Stack gap="xs" mb="xl">
                <Text fw={600} size="sm">Autorizar Novo Usuário (por E-mail):</Text>
                <Group align="flex-end" gap="xs">
                  <TextInput
                    placeholder="exemplo@organizacao.com"
                    value={newUserEmail}
                    onChange={(e) => {
                      setNewUserEmail(e.currentTarget.value);
                      setUserAddError('');
                    }}
                    error={userAddError}
                    radius={0}
                    style={{ flex: 1 }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        handleAddAuthorizedUser();
                      }
                    }}
                  />
                  <Button 
                    leftSection={<IconPlus size={16} />} 
                    onClick={handleAddAuthorizedUser} 
                    loading={addingUser}
                    radius={0}
                  >
                    Autorizar
                  </Button>
                </Group>
              </Stack>

              <Title order={4} mb="xs">Lista de Acesso</Title>
              
              <Stack gap="xs" style={{ maxHeight: '400px', overflowY: 'auto' }}>
                <Divider />
                {/* Fixed administrators */}
                {ALLOWED_EMAILS.map((adminEmail) => (
                  <Paper key={adminEmail} p="xs" withBorder radius={0} bg={colorScheme === 'dark' ? 'dark.8' : 'gray.0'}>
                    <Group justify="space-between">
                      <Box>
                        <Text fw={600} size="sm">{adminEmail}</Text>
                        <Text size="xs" c="dimmed">Administrador Permanente</Text>
                      </Box>
                      <Badge color="blue" radius={0}>Admin</Badge>
                    </Group>
                  </Paper>
                ))}

                {/* Firestore authorized users */}
                {authorizedUsers.filter(item => !ALLOWED_EMAILS.includes(item.email)).map((item) => (
                  <Paper key={item.id} p="xs" withBorder radius={0}>
                    <Group justify="space-between">
                      <Box>
                        <Text fw={600} size="sm">{item.email}</Text>
                        <Text size="xs" c="dimmed">
                          Adicionado em {item.addedAt ? dayjs(item.addedAt.toDate()).format('DD/MM/YYYY HH:mm') : '-'} {item.addedBy ? `por ${item.addedBy}` : ''}
                        </Text>
                      </Box>
                      <ActionIcon 
                        variant="subtle" 
                        color="red" 
                        onClick={() => handleRemoveAuthorizedUser(item.id)}
                        title="Remover autorização"
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Group>
                  </Paper>
                ))}

                {authorizedUsers.filter(item => !ALLOWED_EMAILS.includes(item.email)).length === 0 && (
                  <Text size="sm" c="dimmed" ta="center" py="lg" fs="italic">
                    Nenhum outro usuário adicionado dinamicamente.
                  </Text>
                )}
              </Stack>
            </Paper>
          </Box>
        ) : selectedProjectId ? (
          <Stack gap="md" style={{ flex: 1, overflow: 'hidden' }} p="md">
            {/* Project Navigation Control */}
            <Paper 
              p="xs" 
              withBorder 
              radius={0}
              style={{
                backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-7)' : 'var(--mantine-color-gray-0)',
                borderColor: 'var(--mantine-color-default-border)'
              }}
            >
              <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                {/* Left: Voltar para Meus Projetos */}
                <Group gap="xs" align="center">
                  <Button
                    variant="subtle"
                    size="xs"
                    color="gray"
                    radius={0}
                    leftSection={<IconArrowLeft size={14} />}
                    onClick={() => {
                      setSelectedProjectId(null);
                      setActiveView('projects_list');
                    }}
                  >
                    Meus Projetos
                  </Button>
                  <Divider orientation="vertical" />
                  <Group gap={6} align="center">
                    <IconFolder size={14} color="#228be6" />
                    <Text size="xs" fw={600} c="dimmed">
                      Navegação entre Projetos
                    </Text>
                  </Group>
                </Group>

                {/* Right / Center: Controls (Anterior / Indicador / Próximo / Selecionar) */}
                <Group gap="xs" align="center" wrap="wrap">
                  <Tooltip 
                    label={
                      prevProject 
                        ? `Ir para anterior: "${prevProject.name}" (Alt + ←)` 
                        : currentProjectNavIndex === 0
                        ? 'Você está no primeiro projeto da lista'
                        : 'Projeto atual está arquivado'
                    }
                    radius={0}
                  >
                    <Button
                      size="xs"
                      variant="default"
                      radius={0}
                      leftSection={<IconChevronLeft size={16} />}
                      disabled={!prevProject}
                      onClick={() => prevProject && setSelectedProjectId(prevProject.id)}
                    >
                      Projeto Anterior
                    </Button>
                  </Tooltip>

                  <Badge 
                    size="md" 
                    variant={currentProjectNavIndex !== -1 ? 'light' : 'outline'} 
                    color={currentProjectNavIndex !== -1 ? 'blue' : 'gray'} 
                    radius={0}
                  >
                    {currentProjectNavIndex !== -1 
                      ? `${currentProjectNavIndex + 1} de ${activeProjectsList.length}` 
                      : 'Arquivado (fora da lista ativa)'}
                  </Badge>

                  <Tooltip 
                    label={
                      nextProject 
                        ? `Ir para próximo: "${nextProject.name}" (Alt + →)` 
                        : currentProjectNavIndex === activeProjectsList.length - 1
                        ? 'Você está no último projeto da lista'
                        : currentProjectNavIndex === -1 && activeProjectsList.length > 0
                        ? `Ir para o primeiro ativo: "${activeProjectsList[0].name}"`
                        : 'Sem próximo projeto'
                    }
                    radius={0}
                  >
                    <Button
                      size="xs"
                      variant="default"
                      radius={0}
                      rightSection={<IconChevronRight size={16} />}
                      disabled={!nextProject && !(currentProjectNavIndex === -1 && activeProjectsList.length > 0)}
                      onClick={() => {
                        if (nextProject) {
                          setSelectedProjectId(nextProject.id);
                        } else if (currentProjectNavIndex === -1 && activeProjectsList.length > 0) {
                          setSelectedProjectId(activeProjectsList[0].id);
                        }
                      }}
                    >
                      {currentProjectNavIndex === -1 ? 'Ir para Ativos' : 'Próximo Projeto'}
                    </Button>
                  </Tooltip>

                  {activeProjectsList.length > 0 && (
                    <Select
                      size="xs"
                      placeholder="Ir diretamente para..."
                      value={selectedProjectId || ''}
                      onChange={(val) => {
                        if (val) setSelectedProjectId(val);
                      }}
                      data={activeProjectsList.map((p, idx) => ({
                        value: p.id,
                        label: `${idx + 1}. ${p.name}`
                      }))}
                      style={{ width: 220 }}
                      radius={0}
                      searchable
                      nothingFoundMessage="Nenhum projeto encontrado"
                    />
                  )}
                </Group>
              </Group>
            </Paper>

            <Group justify="space-between" align="center" wrap="wrap" gap="sm">
              <Box>
                <Group gap="sm" align="center" wrap="wrap">
                  <Tooltip label={prevProject ? `Projeto Anterior: ${prevProject.name}` : 'Primeiro projeto'}>
                    <ActionIcon 
                      variant="subtle" 
                      color="gray"
                      size="md" 
                      radius={0}
                      disabled={!prevProject} 
                      onClick={() => prevProject && setSelectedProjectId(prevProject.id)}
                      title="Projeto Anterior"
                    >
                      <IconChevronLeft size={20} />
                    </ActionIcon>
                  </Tooltip>

                  <Title order={2}>{projects.find(p => p.id === selectedProjectId)?.name}</Title>

                  <Tooltip label={nextProject ? `Próximo Projeto: ${nextProject.name}` : 'Último projeto'}>
                    <ActionIcon 
                      variant="subtle" 
                      color="gray"
                      size="md" 
                      radius={0}
                      disabled={!nextProject} 
                      onClick={() => nextProject && setSelectedProjectId(nextProject.id)}
                      title="Próximo Projeto"
                    >
                      <IconChevronRight size={20} />
                    </ActionIcon>
                  </Tooltip>
                  {(() => {
                    const proj = projects.find(p => p.id === selectedProjectId);
                    if (!proj) return null;
                    const getPriorityProps = (priority: string) => {
                      switch (priority) {
                        case 'alta':
                          return { color: 'red', label: 'ALTA' };
                        case 'média':
                          return { color: 'yellow', label: 'MÉDIA' };
                        case 'baixa':
                          return { color: 'blue', label: 'BAIXA' };
                        default:
                          return { color: 'gray', label: 'OUTRA' };
                      }
                    };
                    const pmProps = getPriorityProps(proj.priority);
                    return (
                      <Group gap="xs" align="center">
                        <Badge 
                          size="xs" 
                          variant="filled" 
                          color={pmProps.color} 
                          radius={0}
                          styles={{
                            label: { color: getContrastColor(pmProps.color === 'red' ? '#fa5252' : pmProps.color === 'yellow' ? '#fab005' : '#228be6') }
                          }}
                        >
                          Prioridade {pmProps.label}
                        </Badge>
                        {proj.archived && (
                          <Badge size="xs" variant="outline" color="gray" radius={0}>
                            ARQUIVADO
                          </Badge>
                        )}
                      </Group>
                    );
                  })()}
                </Group>
              </Box>
              <Group gap="xs" align="center">
                <Menu 
                  shadow="md" 
                  width={230} 
                  position="bottom-end" 
                  radius={0} 
                  withinPortal
                >
                  <Menu.Target>
                    <Button 
                      variant="default" 
                      radius={0} 
                      rightSection={<IconChevronDown size={14} />}
                    >
                      Ações do Projeto
                    </Button>
                  </Menu.Target>

                  <Menu.Dropdown>
                    <Menu.Item 
                      leftSection={<IconPlus size={16} />} 
                      onClick={() => { 
                        setEditingTask({ projectId: selectedProjectId } as Task); 
                        setTaskModalOpened(true); 
                      }}
                    >
                      Adicionar Tarefa
                    </Menu.Item>

                    <Menu.Item 
                      leftSection={<IconGitBranch size={16} />} 
                      onClick={() => {
                        setSelectedWorkflowId('');
                        setWorkflowStartDate(null);
                        setWorkflowModalOpened(true);
                      }}
                    >
                      Vincular Fluxo
                    </Menu.Item>

                    <Menu.Item 
                      leftSection={<IconEdit size={16} />} 
                      onClick={() => {
                        const linked = tasks.filter(t => t.projectId === selectedProjectId && (Boolean(t.isFlowTask) || Boolean(t.flowId) || Boolean(t.flowTaskId)));
                        if (linked.length === 0) {
                          setNoFlowModalOpened(true);
                        } else {
                          setEditFlowModalOpened(true);
                        }
                      }}
                    >
                      Editar Fluxo
                    </Menu.Item>

                    <Menu.Item 
                      leftSection={<IconUnlink size={16} />} 
                      onClick={() => {
                        const linked = tasks.filter(t => t.projectId === selectedProjectId && (Boolean(t.isFlowTask) || Boolean(t.flowId) || Boolean(t.flowTaskId)));
                        if (linked.length === 0) {
                          setNoFlowModalOpened(true);
                        } else {
                          setUnlinkFlowModalOpened(true);
                        }
                      }}
                    >
                      Desvincular Fluxo
                    </Menu.Item>

                    <Menu.Item 
                      leftSection={<IconEdit size={16} />} 
                      onClick={() => {
                        const proj = projects.find(p => p.id === selectedProjectId);
                        if (proj) {
                          setEditProjTitle(proj.name);
                          setEditProjPriority(proj.priority);
                          setEditTitlePriorityModalOpened(true);
                        }
                      }}
                    >
                      Editar Título/Prioridade
                    </Menu.Item>

                    {(() => {
                      const proj = projects.find(p => p.id === selectedProjectId);
                      const isArchived = !!proj?.archived;
                      return (
                        <Menu.Item 
                          leftSection={isArchived ? <IconArchiveOff size={16} /> : <IconArchive size={16} />} 
                          onClick={async () => {
                            if (proj) {
                              await handleUpdateProject({ archived: !isArchived }, selectedProjectId!);
                            }
                          }}
                        >
                          {isArchived ? 'Desarquivar Projeto' : 'Arquivar Projeto'}
                        </Menu.Item>
                      );
                    })()}

                    <Menu.Divider />

                    <Menu.Item 
                      color="red" 
                      leftSection={<IconTrash size={16} />} 
                      onClick={() => {
                        setConfirmDeleteProjectModalOpened(true);
                      }}
                    >
                      Excluir Projeto
                    </Menu.Item>
                  </Menu.Dropdown>
                </Menu>
              </Group>
            </Group>

            {/* Main Layout - Horizontal Split */}
            <Group align="stretch" style={{ flex: 1, overflow: 'hidden' }} wrap="nowrap" gap="md">
              {/* Left Side - Description and Gantt Diagram (2/3) */}
              <Stack style={{ flex: 2, overflow: 'hidden' }} gap="md">
                {/* Project Description Card */}
                <Paper shadow="sm" withBorder radius={0} style={{ flex: '0 0 auto', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                  <Box 
                    p={8} 
                    style={{ 
                      cursor: 'pointer',
                      backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-6)' : 'var(--mantine-color-gray-0)',
                      borderBottom: descriptionExpanded ? '1px solid var(--mantine-color-default-border)' : 'none'
                    }}
                    onClick={() => setDescriptionExpanded(!descriptionExpanded)}
                  >
                    <Group justify="space-between" wrap="nowrap" gap={4}>
                      <Title order={5} onClick={() => setDescriptionExpanded(!descriptionExpanded)} style={{ flex: 1 }}>Descrição do Projeto</Title>
                      <Group gap={0}>
                        {descriptionExpanded && !isEditingDescription && (
                          <Group gap={0}>
                            <ActionIcon 
                              variant="subtle" 
                              size="sm" 
                              title="Editar Demandas"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDemandSelectorOpened(true);
                              }}
                            >
                              <IconClipboardList size={16} />
                            </ActionIcon>
                            <ActionIcon 
                              variant="subtle" 
                              size="sm" 
                              title="Editar Descrição"
                              onClick={(e) => {
                                e.stopPropagation();
                                const proj = projects.find(p => p.id === selectedProjectId);
                                setTempDescription(proj?.description || '');
                                setIsEditingDescription(true);
                              }}
                            >
                              <IconEdit size={16} />
                            </ActionIcon>
                          </Group>
                        )}
                        <ActionIcon variant="subtle" size="sm" onClick={() => setDescriptionExpanded(!descriptionExpanded)}>
                          {descriptionExpanded ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
                        </ActionIcon>
                      </Group>
                    </Group>
                  </Box>
                  {descriptionExpanded && (
                    <Box p="md">
                      {isEditingDescription ? (
                        <Box style={{ position: 'relative' }}>
                          <Textarea
                            placeholder="Digite a descrição do projeto"
                            value={tempDescription}
                            onChange={(e) => setTempDescription(e.currentTarget.value)}
                            autosize
                            minRows={4}
                            radius={0}
                            styles={{
                              input: { paddingBottom: '40px' }
                            }}
                          />
                          <Group 
                            gap="xs" 
                            style={{ 
                              position: 'absolute', 
                              bottom: 8, 
                              right: 8, 
                              zIndex: 10 
                            }}
                          >
                            <ActionIcon 
                              variant="filled" 
                              color="red" 
                              size="sm" 
                              radius={0}
                              onClick={() => setIsEditingDescription(false)}
                            >
                              <IconX size={16} />
                            </ActionIcon>
                            <ActionIcon 
                              variant="filled" 
                              color="green" 
                              size="sm" 
                              radius={0}
                              onClick={() => {
                                handleUpdateProject({ description: tempDescription }, selectedProjectId!);
                                setIsEditingDescription(false);
                              }}
                            >
                              <IconCheck size={16} />
                            </ActionIcon>
                          </Group>
                        </Box>
                      ) : (
                        <Box>
                          {projects.find(p => p.id === selectedProjectId)?.demandIds && (projects.find(p => p.id === selectedProjectId)?.demandIds?.length || 0) > 0 && (
                            <Box mb="xs">
                              <Box>
                                <Text size="xs" fw={700} c="blue" inherit component="span" pr={4}>
                                  DEMANDAS:
                                </Text>
                                <Text size="xs" fw={500} inherit component="span">
                                  {projects.find(p => p.id === selectedProjectId)?.demandIds?.join(', ')}
                                </Text>
                              </Box>
                              <Box mt={4}>
                                <Text size="xs" fw={700} c="blue" inherit component="span" pr={4}>
                                  COMPRAS:
                                </Text>
                                <Text size="xs" fw={500} inherit component="span">
                                  {(() => {
                                    const activeProject = projects.find(p => p.id === selectedProjectId);
                                    const projectDemands = demands.filter(d => 
                                      (activeProject?.demandIds && activeProject.demandIds.includes(d.id)) || 
                                      d.projectId === selectedProjectId ||
                                      (d.projectIds && selectedProjectId && d.projectIds.includes(selectedProjectId))
                                    );
                                    const allPurchases = projectDemands.flatMap(d => d.purchases || []).filter(Boolean);
                                    const uniquePurchases = Array.from(new Set(allPurchases));
                                    return uniquePurchases.length > 0 ? uniquePurchases.join(', ') : 'Nenhuma compra associada.';
                                  })()}
                                </Text>
                              </Box>
                              <Divider my={8} />
                            </Box>
                          )}

                          {/* Document and Process Links */}
                          <Group gap="xl" mb="md" align="flex-start" style={{ width: '100%' }}>
                            <Stack gap={2} style={{ minWidth: '220px', flex: 1 }}>
                              <Text size="xs" c="dimmed" fw={700}>PASTA GOOGLE DRIVE</Text>
                              {editingProjectDrive ? (
                                <Group gap="xs" wrap="nowrap" align="center" style={{ width: '100%' }}>
                                  <TextInput
                                    size="xs"
                                    placeholder="Link da pasta no Google Drive"
                                    value={projectDriveDraft}
                                    onChange={(e) => setProjectDriveDraft(e.currentTarget.value)}
                                    radius={0}
                                    style={{ flex: 1 }}
                                  />
                                  <ActionIcon 
                                    size="sm" 
                                    color="green" 
                                    variant="filled" 
                                    radius={0}
                                    onClick={async () => {
                                      await handleUpdateProject({ googleDriveUrl: projectDriveDraft || null }, selectedProjectId!);
                                      setEditingProjectDrive(false);
                                    }}
                                  >
                                    <IconCheck size={14} />
                                  </ActionIcon>
                                  <ActionIcon 
                                    size="sm" 
                                    color="red" 
                                    variant="subtle" 
                                    radius={0}
                                    onClick={() => setEditingProjectDrive(false)}
                                  >
                                    <IconX size={14} />
                                  </ActionIcon>
                                </Group>
                              ) : (
                                <Group gap="xs" wrap="nowrap" align="center">
                                  {projects.find(p => p.id === selectedProjectId)?.googleDriveUrl ? (
                                    <Text 
                                      size="sm" 
                                      component="a" 
                                      href={projects.find(p => p.id === selectedProjectId)?.googleDriveUrl || '#'} 
                                      target="_blank" 
                                      rel="noreferrer noopener" 
                                      c="blue"
                                      style={{ 
                                        textDecoration: 'underline', 
                                        display: 'inline-flex', 
                                        alignItems: 'center', 
                                        gap: '4px',
                                        wordBreak: 'break-all'
                                      }}
                                    >
                                      Acessar Pasta <IconExternalLink size={12} />
                                    </Text>
                                  ) : (
                                    <Text size="sm" c="dimmed" fs="italic">Não informado</Text>
                                  )}
                                  <ActionIcon 
                                    size="xs" 
                                    variant="subtle" 
                                    color="blue" 
                                    radius={0}
                                    onClick={() => {
                                      const p = projects.find(proj => proj.id === selectedProjectId);
                                      setProjectDriveDraft(p?.googleDriveUrl || '');
                                      setEditingProjectDrive(true);
                                    }}
                                  >
                                    <IconEdit size={12} />
                                  </ActionIcon>
                                </Group>
                              )}
                            </Stack>

                            <Stack gap={2} style={{ minWidth: '220px', flex: 1 }}>
                              <Text size="xs" c="dimmed" fw={700}>PROCESSO SEI</Text>
                              {editingProjectSei ? (
                                <Group gap="xs" wrap="nowrap" align="center" style={{ width: '100%' }}>
                                  <TextInput
                                    size="xs"
                                    placeholder="Link do processo no SEI"
                                    value={projectSeiDraft}
                                    onChange={(e) => setProjectSeiDraft(e.currentTarget.value)}
                                    radius={0}
                                    style={{ flex: 1 }}
                                  />
                                  <ActionIcon 
                                    size="sm" 
                                    color="green" 
                                    variant="filled" 
                                    radius={0}
                                    onClick={async () => {
                                      await handleUpdateProject({ seiProcessUrl: projectSeiDraft || null }, selectedProjectId!);
                                      setEditingProjectSei(false);
                                    }}
                                  >
                                    <IconCheck size={14} />
                                  </ActionIcon>
                                  <ActionIcon 
                                    size="sm" 
                                    color="red" 
                                    variant="subtle" 
                                    radius={0}
                                    onClick={() => setEditingProjectSei(false)}
                                  >
                                    <IconX size={14} />
                                  </ActionIcon>
                                </Group>
                              ) : (
                                <Group gap="xs" wrap="nowrap" align="center">
                                  {projects.find(p => p.id === selectedProjectId)?.seiProcessUrl ? (
                                    <Text 
                                      size="sm" 
                                      component="a" 
                                      href={projects.find(p => p.id === selectedProjectId)?.seiProcessUrl || '#'} 
                                      target="_blank" 
                                      rel="noreferrer noopener" 
                                      c="blue"
                                      style={{ 
                                        textDecoration: 'underline', 
                                        display: 'inline-flex', 
                                        alignItems: 'center', 
                                        gap: '4px',
                                        wordBreak: 'break-all'
                                      }}
                                    >
                                      Acessar Processo <IconExternalLink size={12} />
                                    </Text>
                                  ) : (
                                    <Text size="sm" c="dimmed" fs="italic">Não informado</Text>
                                  )}
                                  <ActionIcon 
                                    size="xs" 
                                    variant="subtle" 
                                    color="blue" 
                                    radius={0}
                                    onClick={() => {
                                      const p = projects.find(proj => proj.id === selectedProjectId);
                                      setProjectSeiDraft(p?.seiProcessUrl || '');
                                      setEditingProjectSei(true);
                                    }}
                                  >
                                    <IconEdit size={12} />
                                  </ActionIcon>
                                </Group>
                              )}
                            </Stack>
                          </Group>

                          <Divider my="sm" />

                          <Text size="xs" c="dimmed" fw={700} mb={4}>DESCRIÇÃO</Text>
                          <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                            {projects.find(p => p.id === selectedProjectId)?.description || 'Sem descrição definida.'}
                          </Text>
                        </Box>
                      )}
                    </Box>
                  )}
                </Paper>

                {/* Gantt Diagram Card */}
                <Paper shadow="sm" withBorder radius={0} style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                  <Box p={8} style={{ borderBottom: '1px solid var(--mantine-color-default-border)', backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-6)' : 'var(--mantine-color-gray-0)' }}>
                    <Title order={5}>Linha do Tempo</Title>
                  </Box>
                  <Box style={{ flex: 1, overflow: 'hidden' }}>
                    {filteredTasks.length > 0 ? (
                      <GanttChart 
                        tasks={filteredTasks}
                        projects={projects}
                        tags={tags}
                        onTaskClick={(task) => { setEditingTask(task); setTaskModalOpened(true); }}
                        initialMode="continuous"
                        allowModeSwitch={false}
                        initialDaysToShow={15}
                        showCompleted={showCompleted}
                        onShowCompletedChange={setShowCompleted}
                        initialCenterDate={timelineTargetDate || undefined}
                      />
                    ) : (
                      <Center h="100%">
                        <Text c="dimmed">Nenhuma tarefa para exibir no diagrama.</Text>
                      </Center>
                    )}
                  </Box>
                </Paper>
              </Stack>

              {/* Right Side - Tasks and Comments (1/3) */}
              <Stack style={{ flex: 1, overflow: 'hidden' }} gap="xs">
                {/* Task List Card */}
                <Paper shadow="sm" withBorder radius={0} style={{ flex: expandedSection === 'tasks' ? 1 : '0 0 auto', display: 'flex', flexDirection: 'column', overflow: 'hidden', transition: 'flex 0.3s ease' }}>
                  <Box 
                    p={6} 
                    style={{ 
                      borderBottom: expandedSection === 'tasks' ? '1px solid var(--mantine-color-default-border)' : 'none',
                      cursor: 'pointer',
                      backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-6)' : 'var(--mantine-color-gray-0)'
                    }}
                    onClick={() => setExpandedSection(expandedSection === 'tasks' ? 'comments' : 'tasks')}
                  >
                    <Group justify="space-between">
                      <Title order={5}>Lista de Tarefas</Title>
                      <ActionIcon variant="subtle" size="sm">
                        {expandedSection === 'tasks' ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
                      </ActionIcon>
                    </Group>
                  </Box>
                  {expandedSection === 'tasks' && (
                    <ScrollArea style={{ flex: 1 }} p={8}>
                      <Stack gap={4}>
                        {filteredTasks.length > 0 ? (
                          filteredTasks.map(task => (
                            <Paper key={task.id} p={6} withBorder radius={0}>
                              <Group justify="space-between" wrap="nowrap">
                                <Box style={{ flex: 1, minWidth: 0 }}>
                                  <Group gap={4} wrap="nowrap">
                                    <Text fw={600} size="md" truncate>{task.title}</Text>
                                    {task.isFlowTask && (
                                      <Badge 
                                        size="xs" 
                                        color="grape" 
                                        variant="filled" 
                                        radius={0} 
                                        style={{ height: '18px', flexShrink: 0 }}
                                        leftSection={<IconGitBranch size={10} />}
                                        title="Etapa de fluxo vinculada"
                                      >
                                        Fluxo
                                      </Badge>
                                    )}
                                    <ActionIcon 
                                      variant="subtle" 
                                      size="xs" 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setTimelineTargetDate(task.startDate.toDate());
                                        // Reset target date after a short delay so it can be triggered again for the same date
                                        setTimeout(() => setTimelineTargetDate(null), 100);
                                      }}
                                      title="Centralizar no diagrama"
                                    >
                                      <IconTarget size={14} />
                                    </ActionIcon>
                                    {task.tags.slice(0, 1).map(tagName => {
                                      const tag = tags.find(t => t.name === tagName);
                                      return (
                                        <Badge 
                                          key={tagName} 
                                          size="sm" 
                                          variant="filled" 
                                          color={tag?.color || 'blue'} 
                                          radius={0} 
                                          style={{ height: '18px' }}
                                          styles={{
                                            label: { color: getContrastColor(tag?.color || '#228be6') }
                                          }}
                                        >
                                          {tagName}
                                        </Badge>
                                      );
                                    })}
                                  </Group>
                                  <Text size="sm" c="dimmed">
                                    {dayjs(task.startDate.toDate()).format('D MMM')} - {dayjs(task.endDate.toDate()).format('D MMM')}
                                  </Text>
                                </Box>
                                <Group gap={4} wrap="nowrap">
                                  <Button 
                                    size="xs"
                                    variant={task.progress === 100 ? "filled" : "light"}
                                    color={task.progress === 100 ? "green" : "blue"}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleUpdateTask({ 
                                        id: task.id, 
                                        progress: task.progress === 100 ? 0 : 100 
                                      });
                                    }}
                                    styles={{ 
                                      root: { height: '24px', padding: '0 8px' },
                                      label: { fontSize: '11px' } 
                                    }}
                                  >
                                    {task.progress === 100 ? "Concluída" : "Pendente"}
                                  </Button>
                                  <Menu position="bottom-end">
                                    <Menu.Target>
                                      <ActionIcon radius={0} size="xs" variant="subtle">
                                        <IconDotsVertical size={12} />
                                      </ActionIcon>
                                    </Menu.Target>
                                    <Menu.Dropdown>
                                      <Menu.Item leftSection={<IconEdit size={12} />} onClick={() => { setEditingTask(task); setTaskModalOpened(true); }}>Editar</Menu.Item>
                                      <Menu.Item leftSection={<IconTrash size={12} />} color="red" onClick={() => handleDeleteTask(task.id)}>Excluir</Menu.Item>
                                    </Menu.Dropdown>
                                  </Menu>
                                </Group>
                              </Group>
                            </Paper>
                          ))
                        ) : (
                          <Center p="xl">
                            <Text c="dimmed" size="xs">Nenhuma tarefa.</Text>
                          </Center>
                        )}
                      </Stack>
                    </ScrollArea>
                  )}
                </Paper>

                {/* Comments Card */}
                <Paper shadow="sm" withBorder radius={0} style={{ flex: expandedSection === 'comments' ? 1 : '0 0 auto', display: 'flex', flexDirection: 'column', overflow: 'hidden', transition: 'flex 0.3s ease' }}>
                  <Box 
                    p={6} 
                    style={{ 
                      borderBottom: expandedSection === 'comments' ? '1px solid var(--mantine-color-default-border)' : 'none',
                      cursor: 'pointer',
                      backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-6)' : 'var(--mantine-color-gray-0)'
                    }}
                    onClick={() => setExpandedSection(expandedSection === 'comments' ? 'tasks' : 'comments')}
                  >
                    <Group justify="space-between">
                      <Title order={5}>Comentários</Title>
                      <ActionIcon variant="subtle" size="sm">
                        {expandedSection === 'comments' ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
                      </ActionIcon>
                    </Group>
                  </Box>
                  {expandedSection === 'comments' && (
                    <Box style={{ flex: 1, overflow: 'hidden' }}>
                      <Comments projectId={selectedProjectId} user={user} />
                    </Box>
                  )}
                </Paper>
              </Stack>
            </Group>
          </Stack>
        ) : (
          <Center h="100%">
            <Stack align="center">
              <IconFolder size={48} color="gray" />
              <Text c="dimmed">Selecione ou crie um projeto para começar</Text>
              <Button onClick={() => setProjectModalOpened(true)} radius={0}>Criar Novo Projeto</Button>
            </Stack>
          </Center>
        )}

        <ProjectForm 
          opened={projectModalOpened} 
          onClose={() => {
            setProjectModalOpened(false);
            setEditingProject(null);
          }} 
          onSubmit={async (data) => {
            if (editingProject && editingProject.id) {
              await handleUpdateProject(data);
              setProjectModalOpened(false);
              setEditingProject(null);
            } else {
              const newProjectId = await handleAddProject(data);
              setProjectModalOpened(false);
              setEditingProject(null);
              if (newProjectId) {
                setSelectedProjectId(newProjectId);
                setActiveView('projects');
              }
            }
          }}
          initialProject={editingProject}
          projects={projects}
        />

        <DemandSelectorModal
          opened={demandSelectorOpened}
          onClose={() => setDemandSelectorOpened(false)}
          onSave={async (demandIds) => {
            if (selectedProjectId) {
              await handleUpdateProject({ demandIds }, selectedProjectId);
              setDemandSelectorOpened(false);
            }
          }}
          initialDemandIds={projects.find(p => p.id === selectedProjectId)?.demandIds || []}
          projects={projects}
        />

        <TaskForm 
          opened={taskModalOpened} 
          onClose={() => setTaskModalOpened(false)} 
          onSubmit={editingTask?.id ? handleUpdateTask : handleAddTask}
          onDelete={handleDeleteTask}
          onToggleStatus={(taskId, isCompleted) => handleUpdateTask({ id: taskId, progress: isCompleted ? 100 : 0 })}
          projects={projects}
          initialTask={editingTask}
          userId={user.uid}
        />

        {/* Workflow Binding Modal */}
        <Modal
          opened={workflowModalOpened}
          onClose={() => setWorkflowModalOpened(false)}
          title={<Text fw={700}>Vincular Projeto a Fluxo de Trabalho</Text>}
          radius={0}
          size="md"
          centered
        >
          <Stack gap="md">
            <Text size="sm">
              Selecione um fluxo de trabalho padronizado abaixo para criar automaticamente as etapas correspondentes neste projeto.
            </Text>

            <Select
              label="Fluxo de Trabalho"
              placeholder="Selecionar fluxo"
              data={flows.map(f => ({ value: f.id, label: f.name }))}
              value={selectedWorkflowId}
              onChange={(val) => {
                setSelectedWorkflowId(val || '');
              }}
              required
              radius={0}
            />

            <DateInput
              label="Data de Início do Fluxo (D1)"
              placeholder="Selecione a data de início"
              value={workflowStartDate}
              onChange={setWorkflowStartDate}
              required
              radius={0}
              locale="pt-br"
            />

            {selectedWorkflowId && (
              <Paper p="xs" withBorder bg="var(--mantine-color-grape-light)" style={{ borderColor: 'var(--mantine-color-grape-filled)' }}>
                <Text size="xs" c="grape" fw={600}>
                  As etapas importadas deste fluxo de trabalho serão fixas (título e prazos não poderão ser alterados mais tarde).
                </Text>
                {flows.find(f => f.id === selectedWorkflowId)?.description && (
                  <Text size="xs" c="dimmed" mt={4}>
                    Descrição: {flows.find(f => f.id === selectedWorkflowId)?.description}
                  </Text>
                )}
              </Paper>
            )}

            <Group justify="flex-end" gap="sm" mt="md">
              <Button variant="default" onClick={() => setWorkflowModalOpened(false)} radius={0}>
                Cancelar
              </Button>
              <Button 
                color="grape" 
                onClick={handleBindWorkflow} 
                radius={0}
                disabled={!selectedWorkflowId || !workflowStartDate}
              >
                Vincular e Importar
              </Button>
            </Group>
          </Stack>
        </Modal>

        {/* Debug Data Reset Confirmation Modal */}
        <Modal
          opened={resetModalOpened}
          onClose={() => setResetModalOpened(false)}
          title={<Text fw={700} c="red">Aviso de Segurança: Apagar todos os dados</Text>}
          radius={0}
          size="md"
          centered
        >
          <Stack gap="md">
            <Text size="sm">
              Você está prestes a <strong>APAGAR TODOS OS DADOS</strong> do aplicativo de forma permanente.
            </Text>
            <Text size="sm" c="dimmed">
              Esta ação removerá todos os registros de: Projetos, Demandas, Atividades/Tarefas, Comentários e Etiquetas. Esta operação não pode ser desfeita.
            </Text>
            <Group justify="flex-end" gap="sm">
              <Button variant="default" onClick={() => setResetModalOpened(false)} radius={0}>
                Cancelar
              </Button>
              <Button color="red" onClick={handleResetAllData} radius={0}>
                Sim, Apagar Tudo
              </Button>
            </Group>
          </Stack>
        </Modal>

        {/* Edit Title and Priority Modal */}
        <Modal
          opened={editTitlePriorityModalOpened}
          onClose={() => setEditTitlePriorityModalOpened(false)}
          title={<Text fw={700}>Editar Nome e Prioridade do Projeto</Text>}
          radius={0}
          size="md"
          centered
        >
          <Stack gap="md">
            <TextInput
              label="Nome do Projeto"
              placeholder="Digite o nome do projeto"
              value={editProjTitle}
              onChange={(e) => setEditProjTitle(e.currentTarget.value)}
              required
              radius={0}
            />

            <Select
              label="Prioridade"
              placeholder="Selecione a prioridade"
              data={[
                { value: 'baixa', label: 'Baixa' },
                { value: 'média', label: 'Média' },
                { value: 'alta', label: 'Alta' },
              ]}
              value={editProjPriority}
              onChange={(val) => setEditProjPriority(val as Priority)}
              radius={0}
            />

            <Group justify="flex-end" gap="sm" mt="md">
              <Button variant="default" onClick={() => setEditTitlePriorityModalOpened(false)} radius={0}>
                Cancelar
              </Button>
              <Button 
                onClick={async () => {
                  if (editProjTitle.trim() && selectedProjectId) {
                    await handleUpdateProject({ 
                      name: editProjTitle, 
                      priority: editProjPriority 
                    }, selectedProjectId);
                    setEditTitlePriorityModalOpened(false);
                  }
                }} 
                radius={0}
                disabled={!editProjTitle.trim()}
              >
                Salvar
              </Button>
            </Group>
          </Stack>
        </Modal>

        {/* Confirm Delete Project Modal */}
        <Modal
          opened={confirmDeleteProjectModalOpened}
          onClose={() => setConfirmDeleteProjectModalOpened(false)}
          title={<Text fw={700} c="red">Confirmar Exclusão de Projeto</Text>}
          radius={0}
          size="md"
          centered
        >
          <Stack gap="md">
            <Text size="sm">
              Tem certeza de que deseja excluir o projeto <strong>{projects.find(p => p.id === selectedProjectId)?.name}</strong>?
            </Text>
            <Text size="sm" c="dimmed">
              Esta ação é permanente. Todas as demandas associadas a este projeto serão desvinculadas e retornarão ao estado sem projeto para que possam ser associadas a outros projetos. As tarefas vinculadas a este projeto também serão afetadas.
            </Text>
            <Group justify="flex-end" gap="sm">
              <Button variant="default" onClick={() => setConfirmDeleteProjectModalOpened(false)} radius={0}>
                Cancelar
              </Button>
              <Button 
                color="red" 
                onClick={async () => {
                  if (selectedProjectId) {
                    await handleDeleteProject(selectedProjectId);
                    setConfirmDeleteProjectModalOpened(false);
                  }
                }} 
                radius={0}
              >
                Excluir Projeto
              </Button>
            </Group>
          </Stack>
        </Modal>

        {/* Edit Project Flow Modal */}
        {selectedProjectId && (
          <EditProjectFlowModal
            opened={editFlowModalOpened}
            onClose={() => setEditFlowModalOpened(false)}
            projectId={selectedProjectId}
            projectName={projects.find(p => p.id === selectedProjectId)?.name}
            tasks={tasks}
            flows={flows}
            onSave={handleSaveEditFlow}
          />
        )}

        {/* Unlink Project Flow Modal */}
        {selectedProjectId && (
          <UnlinkProjectFlowModal
            opened={unlinkFlowModalOpened}
            onClose={() => setUnlinkFlowModalOpened(false)}
            projectId={selectedProjectId}
            projectName={projects.find(p => p.id === selectedProjectId)?.name}
            tasks={tasks}
            flows={flows}
            onUnlink={handleUnlinkFlow}
          />
        )}

        {/* Alert when project has no flow linked */}
        <Modal
          opened={noFlowModalOpened}
          onClose={() => setNoFlowModalOpened(false)}
          title={<Text fw={700}>Nenhum Fluxo Vinculado</Text>}
          radius={0}
          size="sm"
          centered
        >
          <Stack gap="md">
            <Text size="sm">
              Este projeto não possui nenhuma tarefa vinculada a um fluxo de trabalho.
            </Text>
            <Text size="xs" c="dimmed">
              Para associar um fluxo e criar suas etapas automaticamente com prazos calculados, use a opção <strong>"Vincular Fluxo"</strong> no menu de Ações do Projeto.
            </Text>
            <Group justify="flex-end">
              <Button variant="default" radius={0} onClick={() => setNoFlowModalOpened(false)}>
                Fechar
              </Button>
            </Group>
          </Stack>
        </Modal>
      </AppShell.Main>
    </AppShell>
  );
}
