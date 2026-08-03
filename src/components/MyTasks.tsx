import React, { useState, useEffect, useMemo } from 'react';
import { 
  Paper, 
  Title, 
  Text, 
  Group, 
  Select, 
  Stack, 
  Card, 
  Badge, 
  Grid, 
  Box, 
  Checkbox, 
  Divider, 
  Loader, 
  Alert,
  Tooltip,
  ActionIcon,
  useMantineColorScheme
} from '@mantine/core';
import { 
  IconUser, 
  IconAlertCircle, 
  IconFolder, 
  IconCalendar, 
  IconClipboardCheck, 
  IconChecks, 
  IconInfoCircle 
} from '@tabler/icons-react';
import { db, getColName, handleFirestoreError, OperationType, useDbEnv } from '../firebase';
import { collection, onSnapshot, query, orderBy, updateDoc, doc } from 'firebase/firestore';
import { Project, Task, Tag, DepartmentTask } from '../types';
import { getContrastColor } from '../utils';
import dayjs from 'dayjs';
import GanttChart from './GanttChart';

interface MyTasksProps {
  user: any;
  projects: Project[];
  tasks: Task[];
  tags: Tag[];
  onTaskClick?: (task: Task) => void;
  onProjectClick?: (projectId: string) => void;
}

export default function MyTasks({ user, projects, tasks, tags, onTaskClick, onProjectClick }: MyTasksProps) {
  const env = useDbEnv();
  const { colorScheme } = useMantineColorScheme();
  const [selectedTagId, setSelectedTagId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('my_tasks_selected_tag_id') || null;
    } catch {
      return null;
    }
  });

  const handleSelectTag = (val: string | null) => {
    setSelectedTagId(val);
    try {
      if (val) {
        localStorage.setItem('my_tasks_selected_tag_id', val);
      } else {
        localStorage.removeItem('my_tasks_selected_tag_id');
      }
    } catch {
      // Ignore localStorage errors if any
    }
  };
  const [showCompleted, setShowCompleted] = useState(true);
  
  // Department Tasks state
  const [deptTasks, setDeptTasks] = useState<DepartmentTask[]>([]);
  const [loadingDeptTasks, setLoadingDeptTasks] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync Department Tasks
  useEffect(() => {
    setLoadingDeptTasks(true);
    const colName = getColName('dept_tasks');
    const q = query(collection(db, colName), orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data()
        })) as DepartmentTask[];
        setDeptTasks(list);
        setLoadingDeptTasks(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, colName);
        setErrorMsg('Erro ao sincronizar tarefas do departamento.');
        setLoadingDeptTasks(false);
      }
    );

    return () => unsubscribe();
  }, [env]);

  // Filter only 'user' tags
  const userTags = useMemo(() => {
    return tags.filter(t => t.type === 'user');
  }, [tags]);

  // Auto-select tag or restore persisted tag
  useEffect(() => {
    if (userTags.length > 0) {
      const exists = userTags.some(t => t.id === selectedTagId);
      if (!selectedTagId || !exists) {
        handleSelectTag(userTags[0].id);
      }
    }
  }, [userTags, selectedTagId]);

  // Selected tag object
  const selectedTag = useMemo(() => {
    return tags.find(t => t.id === selectedTagId) || null;
  }, [tags, selectedTagId]);

  // Filter Project Tasks for this user tag
  const filteredProjectTasks = useMemo(() => {
    if (!selectedTag) return [];
    // Standard Tasks has tags by name, let's match by name
    return tasks.filter(t => t.tags && t.tags.includes(selectedTag.name));
  }, [tasks, selectedTag]);

  // Filter Department Tasks for this user tag
  const filteredDeptTasks = useMemo(() => {
    if (!selectedTagId) return [];
    // Department Tasks has tags by ID, let's match by ID
    return deptTasks.filter(t => t.tags && t.tags.includes(selectedTagId));
  }, [deptTasks, selectedTagId]);

  // Handler to toggle complete on Project Tasks
  const handleToggleProjectTaskComplete = async (task: Task) => {
    try {
      const taskId = task.id;
      const nextProgress = task.progress === 100 ? 0 : 100;
      await updateDoc(doc(db, getColName('tasks'), taskId), { progress: nextProgress });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tasks/${task.id}`);
    }
  };

  // Handler to toggle complete on Department Tasks
  const handleToggleDeptTaskComplete = async (task: DepartmentTask) => {
    try {
      const taskId = task.id;
      await updateDoc(doc(db, getColName('dept_tasks'), taskId), { completed: !task.completed });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `dept_tasks/${task.id}`);
    }
  };

  // Create lookup dictionary for projects
  const projectMap = useMemo(() => {
    const map: Record<string, Project> = {};
    projects.forEach(p => {
      map[p.id] = p;
    });
    return map;
  }, [projects]);

  // Create lookup dictionary for tags
  const tagMap = useMemo(() => {
    const map: Record<string, Tag> = {};
    tags.forEach(t => {
      map[t.id] = t;
    });
    return map;
  }, [tags]);

  const selectData = useMemo(() => {
    return userTags.map(t => ({ value: t.id, label: t.name }));
  }, [userTags]);

  return (
    <Box style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }} p="xs">
      {/* Top Banner / Title */}
      <Group justify="space-between" mb="md" wrap="wrap" gap="md">
        <Box>
          <Text fw={700} size="xl" mb={4}>Minhas Tarefas</Text>
          <Text size="xs" c="dimmed">
            Visualize as tarefas atreladas à sua etiqueta pessoal ou de outros usuários do departamento.
          </Text>
        </Box>

        {/* User Tag Selector */}
        <Group gap="xs" style={{ minWidth: 260 }}>
          <Text size="sm" fw={600}>Responsável (Etiqueta):</Text>
          <Select
            placeholder={userTags.length === 0 ? "Nenhuma etiqueta cadastrada" : "Selecione um usuário..."}
            data={selectData}
            value={selectedTagId}
            onChange={(val) => handleSelectTag(val)}
            radius={0}
            style={{ flex: 1 }}
            leftSection={<IconUser size={16} color={selectedTag?.color || 'gray'} />}
            disabled={userTags.length === 0}
          />
        </Group>
      </Group>

      {errorMsg && (
        <Alert icon={<IconAlertCircle size={16} />} title="Atenção" color="red" mb="md" radius={0}>
          {errorMsg}
        </Alert>
      )}

      {userTags.length === 0 ? (
        <Alert icon={<IconInfoCircle size={16} />} color="blue" radius={0}>
          Não existem etiquetas cadastradas do tipo <strong>Usuário</strong>. Vá para a seção de <strong>Etiquetas</strong> para criar etiquetas de usuário para os membros da sua equipe e comece a delegar tarefas!
        </Alert>
      ) : !selectedTagId ? (
        <Alert icon={<IconInfoCircle size={16} />} color="blue" radius={0}>
          Selecione um responsável acima para visualizar suas tarefas atribuídas.
        </Alert>
      ) : (
        <Box style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'row', gap: '16px', overflow: 'hidden' }}>
          
          {/* Section 1: Project Tasks (Tarefas de Projetos) */}
          <Box style={{ flex: '2 1 0%', minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <Paper shadow="xs" withBorder p="md" radius={0} style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <Group justify="space-between" mb="md" pb="xs" style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
                <Group gap="xs">
                  <IconFolder size={20} color="#228be6" />
                  <Text fw={700} size="md">Tarefas de Projetos</Text>
                </Group>
                <Badge color="blue" radius={0}>
                  {filteredProjectTasks.length} {filteredProjectTasks.length === 1 ? 'tarefa' : 'tarefas'}
                </Badge>
              </Group>

              <Box style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {filteredProjectTasks.length === 0 ? (
                  <Box py="xl" ta="center">
                    <Text size="sm" c="dimmed" fs="italic">Nenhuma tarefa de projeto vinculada a esta etiqueta.</Text>
                  </Box>
                ) : (
                  <GanttChart 
                    tasks={filteredProjectTasks}
                    projects={projects}
                    tags={tags}
                    onTaskClick={onTaskClick || handleToggleProjectTaskComplete}
                    onProjectClick={onProjectClick}
                    initialMode="categorized"
                    initialGroupBy="project"
                    initialDaysToShow={15}
                    initialShowCompleted={showCompleted}
                  />
                )}
              </Box>
            </Paper>
          </Box>

          {/* Section 2: Department Tasks (Tarefas do Departamento) */}
          <Box style={{ flex: '1 1 0%', minWidth: 260, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <Paper shadow="xs" withBorder p="md" radius={0} style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <Group justify="space-between" mb="md" pb="xs" style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
                <Group gap="xs">
                  <IconChecks size={20} color="#12b886" />
                  <Text fw={700} size="md">Tarefas do Departamento</Text>
                </Group>
                <Badge color="teal" radius={0}>
                  {filteredDeptTasks.length} {filteredDeptTasks.length === 1 ? 'tarefa' : 'tarefas'}
                </Badge>
              </Group>

              {loadingDeptTasks ? (
                <Box py="xl" ta="center">
                  <Loader size="sm" />
                </Box>
              ) : (
                <Stack gap="sm" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
                  {filteredDeptTasks.length === 0 ? (
                    <Box py="xl" ta="center">
                      <Text size="sm" c="dimmed" fs="italic">Nenhuma tarefa de departamento vinculada a esta etiqueta.</Text>
                    </Box>
                  ) : (
                    filteredDeptTasks.map((task) => {
                      const isCompleted = !!task.completed;
                      
                      return (
                        <Card 
                          key={task.id} 
                          withBorder 
                          radius={0} 
                          padding="sm"
                          style={{
                            opacity: isCompleted ? 0.75 : 1,
                            backgroundColor: colorScheme === 'dark' 
                              ? (isCompleted ? 'var(--mantine-color-dark-8)' : 'var(--mantine-color-dark-6)')
                              : (isCompleted ? 'var(--mantine-color-gray-0)' : 'white')
                          }}
                        >
                          <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
                            <Group align="flex-start" wrap="nowrap" gap="xs" style={{ flex: 1 }}>
                              <Checkbox
                                checked={isCompleted}
                                onChange={() => handleToggleDeptTaskComplete(task)}
                                size="xs"
                                radius={0}
                                mt={2}
                                aria-label="Marcar tarefa do departamento como concluída"
                              />
                              <Box style={{ flex: 1 }}>
                                <Text 
                                  size="sm" 
                                  style={{ 
                                    textDecoration: isCompleted ? 'line-through' : 'none',
                                    wordBreak: 'break-word',
                                    lineHeight: '1.4'
                                  }}
                                >
                                  {task.description}
                                </Text>

                                <Group gap="xs" mt="xs" wrap="wrap" justify="space-between" align="center">
                                  {/* Author / Creator details */}
                                  <Text size="10px" c="dimmed">
                                    Criada por: {task.userName || task.userEmail.split('@')[0]}
                                  </Text>

                                  <Badge 
                                    size="xs" 
                                    variant="light" 
                                    color="teal" 
                                    radius={0}
                                  >
                                    Criada em: {task.createdAt ? dayjs(task.createdAt.toDate()).format('DD/MM/YYYY') : '-'}
                                  </Badge>
                                </Group>

                                {/* Additional tags attached to this Department Task */}
                                {task.tags && task.tags.filter(id => id !== selectedTagId).length > 0 && (
                                  <Group gap={4} mt={6}>
                                    {task.tags.filter(id => id !== selectedTagId).map(tagId => {
                                      const matchTag = tagMap[tagId];
                                      if (!matchTag) return null;
                                      return (
                                        <Badge 
                                          key={tagId}
                                          size="xs" 
                                          variant="filled" 
                                          color={matchTag.color} 
                                          radius={0}
                                          styles={{
                                            label: { color: getContrastColor(matchTag.color || '#868e96') }
                                          }}
                                        >
                                          {matchTag.name}
                                        </Badge>
                                      );
                                    })}
                                  </Group>
                                )}
                              </Box>
                            </Group>
                          </Group>
                        </Card>
                      );
                    })
                  )}
                </Stack>
              )}
            </Paper>
          </Box>
        </Box>
      )}
    </Box>
  );
}
