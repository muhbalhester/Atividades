import { useState, useEffect } from 'react';
import { Drawer, TextInput, Textarea, Button, Group, Select, MultiSelect, Stack, Paper, Text, Badge, useMantineColorScheme } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { IconCheck, IconClock, IconCircleDashed, IconTrash } from '@tabler/icons-react';
import { Project, Task, Tag } from '../types';
import { getNowSP, toSafeDateSP, startOfDaySP, endOfDaySP } from '../utils';
import { Timestamp, collection, query, onSnapshot, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';

interface TaskFormProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (task: Partial<Task>) => void;
  onDelete?: (taskId: string) => void;
  onToggleStatus?: (taskId: string, isCompleted: boolean) => void;
  projects: Project[];
  initialTask?: Task | null;
  userId: string;
}

export default function TaskForm({ opened, onClose, onSubmit, onDelete, onToggleStatus, projects, initialTask, userId }: TaskFormProps) {
  const env = useDbEnv();
  const { colorScheme } = useMantineColorScheme();
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState<Date | null>(getNowSP());
  const [endDate, setEndDate] = useState<Date | null>(getNowSP());
  const [progress, setProgress] = useState<number>(0);
  const [tags, setTags] = useState<string[]>([]);
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);

  useEffect(() => {
    if (opened) {
      setProjectId(initialTask?.projectId || '');
      setTitle(initialTask?.title || '');
      setDescription(initialTask?.description || '');
      setProgress(initialTask?.progress || 0);
      setError(null);
      setConfirmDelete(false);
      
      setStartDate(toSafeDateSP(initialTask?.startDate));
      setEndDate(toSafeDateSP(initialTask?.endDate));
      setTags(initialTask?.tags || []);
    }
  }, [opened, initialTask]);

  useEffect(() => {
    if (!userId) return;
    const q = query(
      collection(db, getColName('tags')),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setAvailableTags(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Tag)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'tags'));
    return unsubscribe;
  }, [userId, env]);

  const handleToggleStatusClick = () => {
    const isCurrentlyCompleted = progress === 100;
    const newProgress = isCurrentlyCompleted ? 0 : 100;
    setProgress(newProgress);

    if (initialTask?.id) {
      if (onToggleStatus) {
        onToggleStatus(initialTask.id, !isCurrentlyCompleted);
      } else {
        onSubmit({
          id: initialTask.id,
          progress: newProgress,
        });
      }
    }
  };

  const handleConfirmDeleteClick = () => {
    if (initialTask?.id && onDelete) {
      onDelete(initialTask.id);
      onClose();
    }
  };

  const handleSubmit = () => {
    if (!projectId || !title || !startDate || !endDate) return;
    
    // Ensure we have Date objects and normalize times for inclusion using dayjs for robustness
    const start = startOfDaySP(startDate);
    const end = endOfDaySP(endDate);

    if (start > end) {
      setError("A data de início não pode ser posterior à data de término.");
      return;
    }

    setError(null);
    onSubmit({
      id: initialTask?.id,
      projectId,
      title,
      description,
      startDate: Timestamp.fromDate(start),
      endDate: Timestamp.fromDate(end),
      progress: progress,
      tags,
      parentTaskId: initialTask?.parentTaskId || null,
      isFlowTask: initialTask?.isFlowTask || false,
      flowTaskId: initialTask?.flowTaskId || null,
      flowId: initialTask?.flowId || null,
    });
    onClose();
  };

  const isCompleted = progress === 100;

  return (
    <Drawer 
      opened={opened} 
      onClose={onClose} 
      title={initialTask?.id ? "Editar Tarefa" : "Adicionar Tarefa"} 
      position="right"
      size="md"
    >
      <Stack gap="md">
        {error && (
          <Paper p="xs" withBorder style={{ borderColor: 'red', backgroundColor: '#fff5f5' }}>
            <Text c="red" size="sm">{error}</Text>
          </Paper>
        )}

        {/* Existing Task Actions Header (Toggle Status & Delete) */}
        {initialTask?.id && (
          <Paper p="xs" withBorder bg={colorScheme === 'dark' ? 'var(--mantine-color-dark-6)' : 'var(--mantine-color-gray-0)'} radius={0}>
            <Group justify="space-between" align="center" wrap="wrap" gap="xs">
              <Group gap="xs">
                <Text size="xs" fw={700} c="dimmed">Status:</Text>
                <Badge 
                  color={isCompleted ? 'green' : 'orange'} 
                  variant="filled" 
                  radius={0}
                  leftSection={isCompleted ? <IconCheck size={12} /> : <IconClock size={12} />}
                >
                  {isCompleted ? 'CONCLUÍDA' : 'PENDENTE'}
                </Badge>
              </Group>

              <Group gap="xs">
                <Button
                  size="xs"
                  radius={0}
                  variant="light"
                  color={isCompleted ? 'orange' : 'green'}
                  leftSection={isCompleted ? <IconCircleDashed size={14} /> : <IconCheck size={14} />}
                  onClick={handleToggleStatusClick}
                >
                  {isCompleted ? 'Marcar como Pendente' : 'Marcar como Concluída'}
                </Button>

                {onDelete && (
                  <Button
                    size="xs"
                    radius={0}
                    variant="light"
                    color="red"
                    leftSection={<IconTrash size={14} />}
                    onClick={() => setConfirmDelete(prev => !prev)}
                  >
                    Excluir
                  </Button>
                )}
              </Group>
            </Group>

            {confirmDelete && (
              <Paper mt="xs" p="xs" withBorder radius={0} style={{ borderColor: 'var(--mantine-color-red-6)', backgroundColor: colorScheme === 'dark' ? 'rgba(255,0,0,0.1)' : '#fff5f5' }}>
                <Stack gap="xs">
                  <Text size="xs" fw={600} c="red">
                    Tem certeza de que deseja excluir esta tarefa de forma permanente?
                  </Text>
                  <Group justify="flex-end" gap="xs">
                    <Button size="compact-xs" variant="default" radius={0} onClick={() => setConfirmDelete(false)}>
                      Cancelar
                    </Button>
                    <Button size="compact-xs" color="red" radius={0} onClick={handleConfirmDeleteClick}>
                      Sim, Excluir
                    </Button>
                  </Group>
                </Stack>
              </Paper>
            )}
          </Paper>
        )}
        
        {initialTask?.isFlowTask && (
          <Paper p="xs" withBorder radius={0} style={{ borderColor: '#40c057', backgroundColor: '#ebfbee' }}>
            <Text c="green" size="xs" fw={600}>
              Esta é uma tarefa fixa baseada num fluxo de trabalho padronizado. O título, projeto e datas são fixos e não podem ser alterados. Somente descrição e etiquetas são editáveis.
            </Text>
          </Paper>
        )}

        <Select
          label="Projeto"
          placeholder="Selecionar projeto"
          data={projects.map(p => ({ value: p.id, label: p.name }))}
          value={projectId}
          onChange={(val) => setProjectId(val || '')}
          required
          radius={0}
          disabled={!!initialTask?.isFlowTask}
        />
        <TextInput
          label="Título"
          placeholder="Título da tarefa"
          value={title}
          onChange={(e) => setTitle(e.currentTarget.value)}
          required
          radius={0}
          disabled={!!initialTask?.isFlowTask}
        />
        <Textarea
          label="Descrição"
          placeholder="Descrição da tarefa"
          value={description}
          onChange={(e) => setDescription(e.currentTarget.value)}
          radius={0}
          minRows={3}
        />
        <Group grow>
          <DateInput
            label="Data de Início"
            placeholder="Escolher data"
            value={startDate}
            onChange={setStartDate}
            required
            radius={0}
            locale="pt-br"
            disabled={!!initialTask?.isFlowTask}
          />
          <DateInput
            label="Data de Término"
            placeholder="Escolher data"
            value={endDate}
            onChange={setEndDate}
            required
            radius={0}
            locale="pt-br"
            disabled={!!initialTask?.isFlowTask}
          />
        </Group>
        <MultiSelect
          label="Etiquetas"
          placeholder="Pesquise e selecione etiquetas do cadastro"
          data={Array.from(new Set(availableTags.map(t => t.name))) as string[]}
          value={tags}
          onChange={setTags}
          searchable
          nothingFoundMessage="Nenhuma etiqueta encontrada no cadastro"
          radius={0}
          hidePickedOptions
          maxDropdownHeight={200}
        />
        <Group justify="flex-end" mt="xl">
          <Button variant="outline" onClick={onClose} radius={0}>Cancelar</Button>
          <Button onClick={handleSubmit} radius={0}>{initialTask?.id ? "Salvar Alterações" : "Criar Tarefa"}</Button>
        </Group>
      </Stack>
    </Drawer>
  );
}
