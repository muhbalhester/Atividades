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
  Textarea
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
  IconClipboardList
} from '@tabler/icons-react';
import { getContrastColor } from './utils';
import { 
  auth, 
  db, 
  login, 
  logout, 
  handleFirestoreError, 
  OperationType 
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
  doc, 
  Timestamp, 
  orderBy,
  deleteField,
  writeBatch
} from 'firebase/firestore';
import { Project, Task, Tag, GanttTask, ProjectComment } from './types';
import CustomTimeline from './components/CustomTimeline';
import Comments from './components/Comments';
import ProjectForm from './components/ProjectForm';
import TaskForm from './components/TaskForm';
import TagManager from './components/TagManager';
import Dashboard from './components/Dashboard';
import DailyView from './components/DailyView';
import DemandManager from './components/DemandManager';
import DemandSelectorModal from './components/DemandSelectorModal';
import dayjs from 'dayjs';
import 'dayjs/locale/pt-br';

dayjs.locale('pt-br');

const ALLOWED_EMAILS = [
  'muh_balhester@hotmail.com',
  'murilobalhester@usp.br',
  // Adicione outros e-mails autorizados aqui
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
  const { colorScheme, toggleColorScheme } = useMantineColorScheme();
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [allComments, setAllComments] = useState<ProjectComment[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectSearch, setProjectSearch] = useState('');
  const [activeView, setActiveView] = useState<'projects' | 'tags' | 'dashboard' | 'daily' | 'demands'>('dashboard');
  const [showCompleted, setShowCompleted] = useState(true);
  const [timelineTargetDate, setTimelineTargetDate] = useState<Date | null>(null);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [tempDescription, setTempDescription] = useState('');
  const [expandedSection, setExpandedSection] = useState<'tasks' | 'comments'>('tasks');
  const [loading, setLoading] = useState(true);

  const isAuthorized = useMemo(() => {
    if (!user) return false;
    return ALLOWED_EMAILS.includes(user.email || '');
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
  }, [selectedProjectId, activeView]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
      if (!u) {
        setProjects([]);
        setTasks([]);
        setAllComments([]);
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user || !isAuthorized) return;

    setLoading(true);
    const projectsQuery = query(
      collection(db, 'projects'),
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
      collection(db, 'tasks'),
      orderBy('startDate', 'asc')
    );

    const unsubscribeTasks = onSnapshot(tasksQuery, (snapshot) => {
      const tks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task));
      setTasks(tks);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'tasks'));

    const tagsQuery = query(
      collection(db, 'tags'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribeTags = onSnapshot(tagsQuery, (snapshot) => {
      setTags(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Tag)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'tags'));

    const commentsQuery = query(
      collection(db, 'comments'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribeComments = onSnapshot(commentsQuery, (snapshot) => {
      const comms = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProjectComment));
      setAllComments(comms);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'comments'));

    return () => {
      unsubscribeProjects();
      unsubscribeTasks();
      unsubscribeTags();
      unsubscribeComments();
    };
  }, [user]);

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
      const docRef = await addDoc(collection(db, 'projects'), {
        ...data,
        ownerId: user.uid,
        createdAt: Timestamp.now()
      });

      // Update associated demands
      if (data.demandIds && data.demandIds.length > 0) {
        const batch = writeBatch(db);
        for (const demandId of data.demandIds) {
          const demandRef = doc(db, 'demands', demandId.replace(/\//g, '_'));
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
      await updateDoc(doc(db, 'projects', projectId), data);

      // Status change logic for demands if demandIds changed
      if (data.demandIds !== undefined && oldProject) {
        const oldDemandIds = oldProject.demandIds || [];
        const newDemandIds = data.demandIds;

        const batch = writeBatch(db);

        // Demands removed from project
        const removedIds = oldDemandIds.filter(id => !newDemandIds.includes(id));
        for (const id of removedIds) {
          const demandRef = doc(db, 'demands', id.replace(/\//g, '_'));
          batch.update(demandRef, { projectId: deleteField() });
        }

        // Demands added to project
        const addedIds = newDemandIds.filter(id => !oldDemandIds.includes(id));
        for (const id of addedIds) {
          const demandRef = doc(db, 'demands', id.replace(/\//g, '_'));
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
      await deleteDoc(doc(db, 'projects', id));
      if (selectedProjectId === id) setSelectedProjectId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${id}`);
    }
  };

  const handleAddTask = async (data: Partial<Task>) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'tasks'), {
        ...data,
        ownerId: user.uid,
        createdAt: Timestamp.now()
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
          await addDoc(collection(db, 'comments'), {
            projectId: oldTask.projectId,
            text: `Tarefa "${oldTask.title}" marcada como ${isNowCompleted ? 'CONCLUÍDA' : 'PENDENTE'}.`,
            userId: user?.uid,
            userName: 'Sistema',
            isSystem: true,
            createdAt: Timestamp.now()
          });
        }
      }

      await updateDoc(doc(db, 'tasks', taskId), updateData);
      setEditingTask(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
    }
  };

  const handleDeleteTask = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'tasks', id));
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
          </Group>
          <Group>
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
              onClick={() => setActiveView('demands')}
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
      </AppShell.Main>
    </AppShell>
  );
}
