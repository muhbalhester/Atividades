import { useState, useEffect } from 'react';
import { Drawer, TextInput, Textarea, Button, Group, Select, MultiSelect, Stack, Paper, Text } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { Project, Task, Tag } from '../types';
import { getNowSP, toSafeDateSP, startOfDaySP, endOfDaySP } from '../utils';
import { Timestamp, collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';

interface TaskFormProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (task: Partial<Task>) => void;
  projects: Project[];
  initialTask?: Task | null;
  userId: string;
}

export default function TaskForm({ opened, onClose, onSubmit, projects, initialTask, userId }: TaskFormProps) {
  const env = useDbEnv();
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState<Date | null>(getNowSP());
  const [endDate, setEndDate] = useState<Date | null>(getNowSP());
  const [tags, setTags] = useState<string[]>([]);
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (opened) {
      setProjectId(initialTask?.projectId || '');
      setTitle(initialTask?.title || '');
      setDescription(initialTask?.description || '');
      setError(null);
      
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
      progress: initialTask?.progress || 0,
      tags,
      parentTaskId: initialTask?.parentTaskId || null,
      isFlowTask: initialTask?.isFlowTask || false,
      flowTaskId: initialTask?.flowTaskId || null,
      flowId: initialTask?.flowId || null,
    });
    onClose();
  };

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
        
        {initialTask?.isFlowTask && (
          <Paper p="xs" withBorder style={{ borderColor: '#40c057', backgroundColor: '#ebfbee' }}>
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
