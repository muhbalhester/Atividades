import React, { useState, useEffect } from 'react';
import { 
  Grid, 
  Paper, 
  Title, 
  Text, 
  Textarea, 
  Button, 
  Stack, 
  Group, 
  Checkbox, 
  ActionIcon, 
  MultiSelect, 
  Badge,
  Switch,
  Alert,
  Loader,
  Box,
  useMantineColorScheme
} from '@mantine/core';
import { 
  IconTrash, 
  IconPlus, 
  IconAlertCircle,
  IconClipboardCheck,
  IconFilter
} from '@tabler/icons-react';
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  orderBy, 
  query, 
  Timestamp 
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { DepartmentTask, Tag } from '../types';

interface DeptTasksProps {
  user: User;
}

export default function DeptTasks({ user }: DeptTasksProps) {
  const env = useDbEnv();
  const { colorScheme } = useMantineColorScheme();
  const [tasks, setTasks] = useState<DepartmentTask[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [loadingTags, setLoadingTags] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form State
  const [description, setDescription] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter state
  const [showCompleted, setShowCompleted] = useState(true);

  // 1. Sync Department Tasks
  useEffect(() => {
    setLoadingTasks(true);
    const colName = getColName('dept_tasks');
    const q = query(collection(db, colName), orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data()
        })) as DepartmentTask[];
        setTasks(list);
        setLoadingTasks(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, colName);
        setErrorMsg('Erro ao sincronizar tarefas do departamento.');
        setLoadingTasks(false);
      }
    );

    return () => unsubscribe();
  }, [env]);

  // 2. Sync Tags (so they can be mapped and selected)
  useEffect(() => {
    setLoadingTags(true);
    const colName = getColName('tags');
    const q = query(collection(db, colName), orderBy('name', 'asc'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data()
        })) as Tag[];
        setTags(list);
        setLoadingTags(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, colName);
        setErrorMsg('Erro ao sincronizar etiquetas.');
        setLoadingTags(false);
      }
    );

    return () => unsubscribe();
  }, [env]);

  // Handle task submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    if (description.length > 500) {
      setErrorMsg('A descrição ultrapassa o limite de 500 caracteres.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    const colName = getColName('dept_tasks');

    try {
      await addDoc(collection(db, colName), {
        description: description.trim(),
        tags: selectedTags,
        completed: false,
        createdAt: Timestamp.now(),
        userId: user.uid,
        userEmail: user.email || '',
        userName: user.displayName || user.email?.split('@')[0] || 'Nome não obtido'
      });

      // Clear description but keep the form active
      setDescription('');
      setSelectedTags([]);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, colName);
      setErrorMsg('Erro ao criar tarefa do departamento.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Toggle task status
  const handleToggleComplete = async (task: DepartmentTask) => {
    const colName = getColName('dept_tasks');
    try {
      await updateDoc(doc(db, colName, task.id), {
        completed: !task.completed
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${colName}/${task.id}`);
      setErrorMsg('Erro ao atualizar status da tarefa.');
    }
  };

  // Delete task
  const handleDeleteTask = async (taskId: string) => {
    const colName = getColName('dept_tasks');
    try {
      await deleteDoc(doc(db, colName, taskId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${colName}/${taskId}`);
      setErrorMsg('Erro ao excluir tarefa.');
    }
  };

  // Filter Tasks
  const filteredTasks = tasks.filter((t) => {
    if (!showCompleted && t.completed) return false;
    return true;
  });

  // Prepare tags options for MultiSelect
  const tagOptions = tags.map((t) => ({
    value: t.id,
    label: t.name
  }));

  // Create tag mapping for rendering badges in the list
  const tagMap = tags.reduce((acc, t) => {
    acc[t.id] = t;
    return acc;
  }, {} as Record<string, Tag>);

  return (
    <Box p="md" style={{ flex: 1, height: '100%', overflow: 'auto' }}>
      <Group justify="space-between" mb="lg">
        <Group gap="xs">
          <IconClipboardCheck size={28} className="text-blue-600" />
          <div>
            <Title order={2} style={{ fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
              Tarefas do Departamento
            </Title>
            <Text size="xs" c="dimmed">
              Organização de pendências departamentais não atreladas a projetos ou compras
            </Text>
          </div>
        </Group>
      </Group>

      {errorMsg && (
        <Alert icon={<IconAlertCircle size={16} />} title="Atenção" color="red" mb="md" radius={0} withCloseButton onClose={() => setErrorMsg(null)}>
          {errorMsg}
        </Alert>
      )}

      <Grid gutter="md">
        {/* Caixa da Esquerda: Lista de Tarefas (2/3 da largura) */}
        <Grid.Col span={{ base: 12, md: 8 }}>
          <Paper shadow="xs" withBorder p="md" radius={0} style={{ minHeight: 350, display: 'flex', flexDirection: 'column' }}>
            <Group justify="space-between" mb="md" style={{ borderBottom: '1px solid var(--mantine-color-default-border)', paddingBottom: '8px' }}>
              <Text fw={600} size="sm">Lista de Afazeres</Text>
              
              <Group gap="xs">
                <IconFilter size={14} className="text-gray-400 dark:text-neutral-500" />
                <Switch
                  label="Exibir concluídas"
                  size="xs"
                  checked={showCompleted}
                  onChange={(e) => setShowCompleted(e.currentTarget.checked)}
                  radius={0}
                />
              </Group>
            </Group>

            {loadingTasks || loadingTags ? (
              <Box style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexGrow: 1 }} py="xl">
                <Loader size="sm" />
              </Box>
            ) : filteredTasks.length === 0 ? (
              <Box style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', flexGrow: 1 }} py="xl">
                <Text size="sm" c="dimmed">Nenhuma tarefa encontrada.</Text>
              </Box>
            ) : (
              <Stack gap="xs" style={{ flexGrow: 1 }}>
                {filteredTasks.map((task) => (
                  <Paper 
                    key={task.id} 
                    withBorder 
                    p="xs" 
                    radius={0}
                    style={{ 
                      transition: 'all 0.15s ease',
                      backgroundColor: colorScheme === 'dark'
                        ? (task.completed ? 'var(--mantine-color-dark-8)' : 'var(--mantine-color-dark-6)')
                        : (task.completed ? 'var(--mantine-color-gray-0)' : 'white')
                    }}
                    className="hover:border-blue-200"
                  >
                    <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
                      <Group align="flex-start" wrap="nowrap" gap="xs" style={{ flexGrow: 1 }}>
                        <Checkbox
                          checked={task.completed}
                          onChange={() => handleToggleComplete(task)}
                          size="xs"
                          radius={0}
                          mt={2}
                          aria-label="Marcar como concluída"
                        />
                        <div style={{ flexGrow: 1, minWidth: 0 }}>
                          <Text 
                            size="xs" 
                            style={{ 
                              textDecoration: task.completed ? 'line-through' : 'none',
                              color: task.completed 
                                ? (colorScheme === 'dark' ? 'var(--mantine-color-dark-3)' : 'var(--mantine-color-gray-5)') 
                                : 'inherit',
                              wordBreak: 'break-word',
                              lineHeight: '1.4'
                            }}
                          >
                            {task.description}
                          </Text>
                          {task.tags && task.tags.length > 0 && (
                            <Group gap={4} mt={6} wrap="nowrap" style={{ overflow: 'hidden' }}>
                              {task.tags.map((tagId) => {
                                const realTag = tagMap[tagId];
                                if (!realTag) return null;
                                return (
                                  <Badge 
                                    key={tagId} 
                                    size="xxs" 
                                    radius={0}
                                    variant="filled"
                                    style={{ 
                                      backgroundColor: realTag.color,
                                      color: 'white',
                                      fontSize: '9px',
                                      padding: '0 4px',
                                      height: '14px'
                                    }}
                                  >
                                    {realTag.name}
                                  </Badge>
                                );
                              })}
                            </Group>
                          )}
                          <Group gap="xs" mt={4}>
                            <Text size="10px" c="dimmed">
                              Incluído por: <span style={{ fontWeight: 500 }}>{task.userName || task.userEmail}</span>
                            </Text>
                            <Text size="10px" c="dimmed">•</Text>
                            <Text size="10px" c="dimmed">
                              {task.createdAt?.toDate ? task.createdAt.toDate().toLocaleDateString('pt-BR') : ''}
                            </Text>
                          </Group>
                        </div>
                      </Group>

                      <ActionIcon 
                        variant="subtle" 
                        color="red" 
                        size="sm" 
                        radius={0}
                        onClick={() => handleDeleteTask(task.id)}
                        title="Deletar tarefa"
                      >
                        <IconTrash size={14} />
                      </ActionIcon>
                    </Group>
                  </Paper>
                ))}
              </Stack>
            )}
          </Paper>
        </Grid.Col>

        {/* Caixa da Direita: Formulário de Inclusão (1/3 da largura) */}
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Paper shadow="xs" withBorder p="md" radius={0}>
            <Text fw={600} size="sm" mb="md" style={{ borderBottom: '1px solid var(--mantine-color-default-border)', paddingBottom: '8px' }}>
              Incluir Nova Tarefa
            </Text>

            <form onSubmit={handleSubmit}>
              <Stack gap="md">
                <div>
                  <Textarea
                    placeholder="Descrição da pendência departamental..."
                    label="Descrição"
                    value={description}
                    onChange={(e) => setDescription(e.currentTarget.value)}
                    required
                    minRows={3}
                    maxRows={5}
                    maxLength={500}
                    radius={0}
                    size="xs"
                    styles={{
                      label: { fontWeight: 500, marginBottom: 4 }
                    }}
                  />
                  <Group justify="flex-end" mt={4}>
                    <Text size="10px" c={description.length >= 480 ? 'red' : 'dimmed'}>
                      {description.length}/500 caracteres
                    </Text>
                  </Group>
                </div>

                <MultiSelect
                  label="Etiquetas"
                  placeholder="Selecione as etiquetas"
                  data={tagOptions}
                  value={selectedTags}
                  onChange={setSelectedTags}
                  radius={0}
                  size="xs"
                  searchable
                  clearable
                  nothingFoundMessage="Nenhuma etiqueta encontrada"
                  styles={{
                    label: { fontWeight: 500, marginBottom: 4 }
                  }}
                />

                <Button 
                  type="submit" 
                  disabled={isSubmitting || !description.trim()} 
                  loading={isSubmitting}
                  radius={0}
                  size="xs"
                  leftSection={<IconPlus size={14} />}
                  fullWidth
                >
                  Confirmar Inclusão
                </Button>
              </Stack>
            </form>
          </Paper>
        </Grid.Col>
      </Grid>
    </Box>
  );
}
