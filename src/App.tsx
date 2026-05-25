import { useState, useEffect, useMemo } from 'react';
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
  Modal
} from '@mantine/core';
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
  IconTable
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
  getDocs
} from 'firebase/firestore';
import { Project, Task, Tag, GanttTask, ProjectComment, Demand } from './types';
import CustomTimeline from './components/CustomTimeline';
import Comments from './components/Comments';
import ProjectForm from './components/ProjectForm';
import TaskForm from './components/TaskForm';
import TagManager from './components/TagManager';
import Dashboard from './components/Dashboard';
import DailyView from './components/DailyView';
import DemandManager from './components/DemandManager';
import DemandSelectorModal from './components/DemandSelectorModal';
import ConsolidatedView from './components/ConsolidatedView';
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
  const [activeView, setActiveView] = useState<'projects' | 'tags' | 'dashboard' | 'daily' | 'demands' | 'users' | 'consolidated'>('dashboard');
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
      if (projs.length > 0 && !selectedProjectId) {
        setSelectedProjectId(projs[0].id);
      }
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

    return () => {
      unsubscribeProjects();
      unsubscribeTasks();
      unsubscribeTags();
      unsubscribeComments();
      unsubscribeDemands();
    };
  }, [user, isAuthorized, env]);

  const filteredProjects = useMemo(() => {
    return projects.filter(p => p.name.toLowerCase().includes(projectSearch.toLowerCase()));
  }, [projects, projectSearch]);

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

  const handleAddProject = async (data: Partial<Project>) => {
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
          batch.update(demandRef, { projectId: docRef.id });
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'projects');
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
          batch.update(demandRef, { projectId: deleteField() });
        }

        // Demands added to project
        const addedIds = newDemandIds.filter(id => !oldDemandIds.includes(id));
        for (const id of addedIds) {
          const demandRef = doc(db, getColName('demands'), id.replace(/\//g, '_'));
          batch.update(demandRef, { projectId: projectId });
        }

        await batch.commit();
      }

      setEditingProject(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${projectId}`);
    }
  };

  const handleDeleteProject = async (id: string) => {
    try {
      await deleteDoc(doc(db, getColName('projects'), id));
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
      await addDoc(collection(db, getColName('tasks')), {
        ...data,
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

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{ width: 300, breakpoint: 'sm' }}
      padding="md"
    >
      <AppShell.Header p="xs">
        <Group justify="space-between" h="100%">
          <Group>
            <IconTimeline size={28} color="#228be6" />
            <Title order={3}>Atividades</Title>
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

      <AppShell.Navbar p="xs">
        <AppShell.Section mb="sm">
          <Stack gap="xs">
            <NavLink
              label="Dashboard"
              leftSection={<IconLayoutDashboard size={18} />}
              active={activeView === 'dashboard'}
              onClick={() => setActiveView('dashboard')}
              radius={0}
            />
            <NavLink
              label="Etiquetas"
              leftSection={<IconTags size={18} />}
              active={activeView === 'tags'}
              onClick={() => setActiveView('tags')}
              radius={0}
            />
            <NavLink
              label="Visão Diária"
              leftSection={<IconCalendar size={18} />}
              active={activeView === 'daily'}
              onClick={() => setActiveView('daily')}
              radius={0}
            />
            <NavLink
              label="Gestor de Demandas"
              leftSection={<IconClipboardList size={18} />}
              active={activeView === 'demands'}
              onClick={() => {
                setActiveView('demands');
                setSelectedProjectId(null);
              }}
              radius={0}
            />
            <NavLink
              label="Visão Consolidada"
              leftSection={<IconTable size={18} />}
              active={activeView === 'consolidated'}
              onClick={() => {
                setActiveView('consolidated');
                setSelectedProjectId(null);
              }}
              radius={0}
            />
          </Stack>
          <Divider my="sm" />
        </AppShell.Section>

          <AppShell.Section grow component={ScrollArea}>
            <TextInput
              placeholder="Buscar projetos..."
              mb="md"
              leftSection={<IconSearch size={14} />}
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.currentTarget.value)}
              radius={0}
            />
            <Group justify="space-between" mb="md" px="xs">
              <Text fw={700} size="sm" c="dimmed" tt="uppercase">Meus Projetos</Text>
              <ActionIcon variant="light" color="blue" onClick={() => { setEditingProject(null); setProjectModalOpened(true); }} radius={0}>
                <IconPlus size={16} />
              </ActionIcon>
            </Group>
            {filteredProjects.map((proj) => (
              <NavLink
                key={proj.id}
                label={proj.name}
                description={
                  <Badge 
                    size="xs" 
                    variant="filled" 
                    color={proj.priority === 'alta' ? 'red' : proj.priority === 'média' ? 'yellow' : 'blue'}
                    radius={0}
                    styles={{
                      label: { color: getContrastColor(proj.priority === 'alta' ? '#fa5252' : proj.priority === 'média' ? '#fab005' : '#228be6') }
                    }}
                  >
                    {proj.priority}
                  </Badge>
                }
                active={selectedProjectId === proj.id && activeView === 'projects'}
                onClick={() => {
                  setSelectedProjectId(proj.id);
                  setActiveView('projects');
                }}
                leftSection={<IconFolder size={16} />}
                radius={0}
                rightSection={
                  <Menu position="right-start">
                    <Menu.Target>
                      <ActionIcon size="sm" onClick={(e) => e.stopPropagation()} radius={0}>
                        <IconDotsVertical size={14} />
                      </ActionIcon>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Item leftSection={<IconEdit size={14} />} onClick={() => { setEditingProject(proj); setProjectModalOpened(true); }}>Editar</Menu.Item>
                      <Menu.Item leftSection={<IconTrash size={14} />} color="red" onClick={() => handleDeleteProject(proj.id)}>Excluir</Menu.Item>
                    </Menu.Dropdown>
                  </Menu>
                }
              />
            ))}
          </AppShell.Section>
        <AppShell.Section>
          <Divider my="sm" />
          <Group justify="space-between" px="xs" pb="xs">
            <Text size="xs" c="dimmed">{user.email}</Text>
            <ActionIcon variant="subtle" color="red" onClick={logout} title="Sair">
              <IconLogout size={16} />
            </ActionIcon>
          </Group>
        </AppShell.Section>
      </AppShell.Navbar>

      <AppShell.Main style={{ height: 'calc(100vh - 60px)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {loading ? (
          <Center h="100%">
            <Loader />
          </Center>
        ) : activeView === 'dashboard' ? (
          <Box style={{ flex: 1, overflow: 'hidden' }} p="md">
            <Dashboard 
              projects={projects} 
              tasks={tasks} 
              comments={allComments}
              onTaskClick={(task) => { setEditingTask(task); setTaskModalOpened(true); }}
              onProjectClick={(projectId) => { setSelectedProjectId(projectId); setActiveView('projects'); }}
              userId={user.uid}
            />
          </Box>
        ) : activeView === 'demands' ? (
          <Box style={{ flex: 1, overflow: 'hidden' }} p="md">
            <DemandManager onNavigateToProject={(id) => {
              setSelectedProjectId(id);
              setActiveView('projects');
            }} />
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
            <Group justify="space-between">
              <Box>
                <Title order={2}>{projects.find(p => p.id === selectedProjectId)?.name}</Title>
              </Box>
              <Button leftSection={<IconPlus size={18} />} onClick={() => { setEditingTask({ projectId: selectedProjectId } as Task); setTaskModalOpened(true); }} radius={0}>
                Adicionar Tarefa
              </Button>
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
                              <Text size="xs" fw={700} c="blue" inherit component="span" pr={4}>
                                DEMANDAS:
                              </Text>
                              <Text size="xs" fw={500} inherit component="span">
                                {projects.find(p => p.id === selectedProjectId)?.demandIds?.join(', ')}
                              </Text>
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
                      <CustomTimeline 
                        tasks={filteredTasks} 
                        onTaskClick={(task) => { setEditingTask(task); setTaskModalOpened(true); }}
                        showCompleted={showCompleted}
                        onToggleShowCompleted={setShowCompleted}
                        targetDate={timelineTargetDate}
                        userId={user.uid}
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
          onClose={() => setProjectModalOpened(false)} 
          onSubmit={editingProject ? handleUpdateProject : handleAddProject}
          initialProject={editingProject}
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
        />

        <TaskForm 
          opened={taskModalOpened} 
          onClose={() => setTaskModalOpened(false)} 
          onSubmit={editingTask?.id ? handleUpdateTask : handleAddTask}
          projects={projects}
          initialTask={editingTask}
          userId={user.uid}
        />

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
      </AppShell.Main>
    </AppShell>
  );
}
