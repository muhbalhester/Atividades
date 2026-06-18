import { useState, useEffect, useMemo, ReactNode } from 'react';
import { 
  Stack, 
  Title, 
  Button, 
  Group, 
  Paper, 
  Text, 
  ActionIcon, 
  TextInput, 
  Textarea, 
  Modal, 
  SimpleGrid, 
  Card, 
  Badge, 
  Menu, 
  Select, 
  MultiSelect, 
  NumberInput, 
  Box, 
  useMantineColorScheme,
  Alert,
  Divider,
  ScrollArea,
  Tooltip
} from '@mantine/core';
import { 
  IconPlus, 
  IconEdit, 
  IconTrash, 
  IconArrowLeft, 
  IconBinary, 
  IconTags, 
  IconDotsVertical, 
  IconFolderFilled, 
  IconInfoCircle,
  IconClock,
  IconChevronUp,
  IconChevronDown,
  IconX,
  IconCheck,
  IconAlertCircle
} from '@tabler/icons-react';

import { Flow, FlowTask, Tag } from '../types';
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';
import { 
  collection, 
  query, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  writeBatch, 
  orderBy 
} from 'firebase/firestore';
import { getContrastColor, getNowTimestampSP } from '../utils';
import { User } from 'firebase/auth';
import FlowTimeline from './FlowTimeline';

interface FlowManagerProps {
  user: User;
}

export default function FlowManager({ user }: FlowManagerProps) {
  const env = useDbEnv();
  const { colorScheme } = useMantineColorScheme();

  // Firestore local state
  const [flows, setFlows] = useState<Flow[]>([]);
  const [flowTasks, setFlowTasks] = useState<FlowTask[]>([]);

  // Navigation state within Flow Manager
  // Can either be listing flows or viewing a specific flow detailed view
  const [selectedFlowId, setSelectedFlowId] = useState<string | null>(null);

  // Modals state
  const [flowModalOpened, setFlowModalOpened] = useState(false);
  const [editingFlow, setEditingFlow] = useState<Flow | null>(null);

  const [taskModalOpened, setTaskModalOpened] = useState(false);
  const [editingTask, setEditingTask] = useState<FlowTask | null>(null);

  // Flow form fields
  const [flowName, setFlowName] = useState('');
  const [flowDescription, setFlowDescription] = useState('');

  // FlowTask form fields
  const [taskFlowId, setTaskFlowId] = useState<string>('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskStartDay, setTaskStartDay] = useState<number>(1);
  const [taskEndDay, setTaskEndDay] = useState<number>(5);

  // Flow description expanded accordion state
  const [descriptionExpanded, setDescriptionExpanded] = useState(true);
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [tempDescription, setTempDescription] = useState('');

  // Firestore Subscriptions
  useEffect(() => {
    if (!user) return;

    // Flows listen
    const flowsQuery = query(
      collection(db, getColName('flows')),
      orderBy('createdAt', 'desc')
    );
    const unsubscribeFlows = onSnapshot(flowsQuery, (snapshot) => {
      setFlows(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Flow)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'flows'));

    // FlowTasks listen
    const flowTasksQuery = query(
      collection(db, getColName('flow_tasks')),
      orderBy('startDay', 'asc')
    );
    const unsubscribeTasks = onSnapshot(flowTasksQuery, (snapshot) => {
      setFlowTasks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FlowTask)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'flow_tasks'));

    return () => {
      unsubscribeFlows();
      unsubscribeTasks();
    };
  }, [user, env]);

  // Selected flow cached object
  const currentFlow = useMemo(() => {
    return flows.find(f => f.id === selectedFlowId) || null;
  }, [flows, selectedFlowId]);

  // Tasks associated with the currently viewed flow
  const currentFlowTasks = useMemo(() => {
    if (!selectedFlowId) return [];
    return flowTasks.filter(t => t.flowId === selectedFlowId);
  }, [flowTasks, selectedFlowId]);

  // Handle open modal for flow creation/editing
  const handleOpenFlowModal = (flowToEdit: Flow | null = null) => {
    if (flowToEdit) {
      setEditingFlow(flowToEdit);
      setFlowName(flowToEdit.name);
      setFlowDescription(flowToEdit.description || '');
    } else {
      setEditingFlow(null);
      setFlowName('');
      setFlowDescription('');
    }
    setFlowModalOpened(true);
  };

  // Create or Update flow action
  const handleSaveFlow = async () => {
    if (!flowName.trim()) return;

    try {
      if (editingFlow) {
        await updateDoc(doc(db, getColName('flows'), editingFlow.id), {
          name: flowName.trim(),
          description: flowDescription.trim()
        });
        setFlowModalOpened(false);
      } else {
        const docRef = await addDoc(collection(db, getColName('flows')), {
          name: flowName.trim(),
          description: flowDescription.trim(),
          ownerId: user.uid,
          createdAt: getNowTimestampSP()
        });
        
        setFlowModalOpened(false);
        // Automatically open the flow details view for the newly created flow
        setSelectedFlowId(docRef.id);
        setDescriptionExpanded(true);
      }
    } catch (err) {
      handleFirestoreError(err, editingFlow ? OperationType.UPDATE : OperationType.CREATE, 'flows');
    }
  };

  // Delete Flow alongside all associated flow tasks in batch
  const handleDeleteFlow = async (flowId: string) => {
    if (!window.confirm('Tem certeza de que deseja excluir este fluxo e todas as suas etapas? Esta ação não pode ser desfeita.')) {
      return;
    }

    try {
      const batch = writeBatch(db);
      
      // Delete the flow document
      batch.delete(doc(db, getColName('flows'), flowId));

      // Query-less delete tasks in batch
      const childTasks = flowTasks.filter(t => t.flowId === flowId);
      childTasks.forEach(task => {
        batch.delete(doc(db, getColName('flow_tasks'), task.id));
      });

      await batch.commit();

      if (selectedFlowId === flowId) {
        setSelectedFlowId(null);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `flows/${flowId}`);
    }
  };

  // Handle open modal for flow-task creation/editing
  const handleOpenTaskModal = (taskToEdit: FlowTask | null = null) => {
    if (taskToEdit) {
      setEditingTask(taskToEdit);
      setTaskFlowId(taskToEdit.flowId);
      setTaskTitle(taskToEdit.title);
      setTaskDescription(taskToEdit.description || '');
      setTaskStartDay(taskToEdit.startDay);
      setTaskEndDay(taskToEdit.endDay);
    } else {
      setEditingTask(null);
      setTaskFlowId(selectedFlowId || flows[0]?.id || '');
      setTaskTitle('');
      setTaskDescription('');
      setTaskStartDay(1);
      setTaskEndDay(5);
    }
    setTaskModalOpened(true);
  };

  // Save flow task (Etapa do Fluxo)
  const handleSaveTask = async () => {
    if (!taskTitle.trim() || !taskFlowId) return;

    if (taskStartDay > taskEndDay) {
      alert('O dia de início não pode ser maior do que o dia de término!');
      return;
    }

    try {
      const taskData = {
        flowId: taskFlowId,
        title: taskTitle.trim(),
        description: taskDescription.trim(),
        startDay: taskStartDay,
        endDay: taskEndDay
      };

      if (editingTask) {
        await updateDoc(doc(db, getColName('flow_tasks'), editingTask.id), taskData);
      } else {
        await addDoc(collection(db, getColName('flow_tasks')), {
          ...taskData,
          ownerId: user.uid,
          createdAt: getNowTimestampSP()
        });
      }
      setTaskModalOpened(false);
    } catch (err) {
      handleFirestoreError(err, editingTask ? OperationType.UPDATE : OperationType.CREATE, 'flow_tasks');
    }
  };

  // Delete Flow Task
  const handleDeleteTask = async (taskId: string) => {
    if (!window.confirm('Excluir esta etapa do fluxo?')) return;
    try {
      await deleteDoc(doc(db, getColName('flow_tasks'), taskId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `flow_tasks/${taskId}`);
    }
  };

  // Removed flow tag badges as requested

  // Reset temp description when flow or edit state changes
  useEffect(() => {
    if (currentFlow) {
      setTempDescription(currentFlow.description || '');
    }
  }, [currentFlow, isEditingDescription]);

  return (
    <Box style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* ────────────────────────────────────────────────────────
          CASO 1: LISTANDO TODOS OS FLUXOS CADASTRADOS 
         ──────────────────────────────────────────────────────── */}
      {!selectedFlowId ? (
        <ScrollViewAndFadePanel>
          <Group justify="space-between" mb="lg">
            <Box>
              <Title order={2} mb={4}>Fluxos de Trabalho Padronizados</Title>
              <Text size="sm" c="dimmed">
                Configure sequências de etapas estruturadas em dias sequenciais (D1, D2, D3...) para replicar processos recorrentes na organização.
              </Text>
            </Box>
            <Button 
              leftSection={<IconPlus size={16} />} 
              onClick={() => handleOpenFlowModal(null)}
              radius={0}
            >
              Novo Fluxo
            </Button>
          </Group>

          {flows.length === 0 ? (
            <Alert icon={<IconInfoCircle size={18} />} title="Nenhum fluxo cadastrado" color="blue" radius={0} mt="lg">
              Comece criando uma sequência de tarefas de trabalho padronizada clicando no botão "Novo Fluxo" no topo desta tela.
            </Alert>
          ) : (
            <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="md">
              {flows.map((flow) => {
                const count = flowTasks.filter(t => t.flowId === flow.id).length;
                const lastTaskDay = count > 0 ? Math.max(...flowTasks.filter(t => t.flowId === flow.id).map(t => t.endDay)) : 0;
                
                return (
                  <Card 
                    key={flow.id} 
                    shadow="sm" 
                    padding="md" 
                    withBorder 
                    radius={0}
                    style={{
                      display: 'flex', 
                      flexDirection: 'column', 
                      justifyContent: 'space-between',
                      minHeight: '210px'
                    }}
                  >
                    <Box>
                      <Group justify="space-between" align="flex-start" mb="xs" wrap="nowrap">
                        <Group gap="xs" wrap="nowrap">
                          <IconBinary size={20} color="#228be6" style={{ flexShrink: 0 }} />
                          <Text 
                            fw={700} 
                            size="md" 
                            style={{ cursor: 'pointer', lineHeight: 1.2 }} 
                            onClick={() => {
                              setSelectedFlowId(flow.id);
                              setDescriptionExpanded(true);
                            }}
                          >
                            {flow.name}
                          </Text>
                        </Group>
                        
                        <Menu position="bottom-end">
                          <Menu.Target>
                            <ActionIcon size="sm" variant="subtle" radius={0}>
                              <IconDotsVertical size={16} />
                            </ActionIcon>
                          </Menu.Target>
                          <Menu.Dropdown>
                            <Menu.Item 
                              leftSection={<IconEdit size={14} />} 
                              onClick={() => handleOpenFlowModal(flow)}
                            >
                              Editar Fluxo
                            </Menu.Item>
                            <Menu.Item 
                              leftSection={<IconTrash size={14} />} 
                              color="red" 
                              onClick={() => handleDeleteFlow(flow.id)}
                            >
                              Excluir Fluxo
                            </Menu.Item>
                          </Menu.Dropdown>
                        </Menu>
                      </Group>

                      {/* Info bar */}
                      <Group gap={6} mb="sm" wrap="wrap">
                        <Badge size="xs" variant="light" color="blue" radius={0}>
                          {count} {count === 1 ? 'Etapa' : 'Etapas'}
                        </Badge>
                        {lastTaskDay > 0 && (
                          <Badge size="xs" variant="outline" color="indigo" radius={0}>
                            Duração: {lastTaskDay} dias
                          </Badge>
                        )}
                      </Group>

                      {/* Truncated description */}
                      <Text size="sm" c="dimmed" lineClamp={3} style={{ fontSize: '13px', minHeight: '40px' }}>
                        {flow.description || 'Sem descrição inserida para este fluxo.'}
                      </Text>
                    </Box>

                    <Button 
                      variant="light" 
                      color="blue" 
                      size="xs" 
                      fullWidth 
                      radius={0}
                      mt="md"
                      onClick={() => {
                        setSelectedFlowId(flow.id);
                        setDescriptionExpanded(true);
                        setIsEditingDescription(false);
                      }}
                    >
                      Acessar Fluxo
                    </Button>
                  </Card>
                );
              })}
            </SimpleGrid>
          )}
        </ScrollViewAndFadePanel>
      ) : (
        /* ────────────────────────────────────────────────────────
            CASO 2: VISUALIZAÇÃO DETALHADA DO FLUXO SELECIONADO 
            (Imitando perfeitamente a UI de página de Projeto)
           ──────────────────────────────────────────────────────── */
        <Stack gap="md" style={{ flex: 1, overflow: 'hidden' }} p="xs">
          
          {/* Header Area */}
          <Group justify="space-between" align="center">
            <Group gap="xs">
              <Button 
                variant="subtle" 
                size="xs" 
                onClick={() => setSelectedFlowId(null)} 
                leftSection={<IconArrowLeft size={16} />}
                radius={0}
              >
                Voltar aos Fluxos
              </Button>
              <Divider orientation="vertical" />
              <Title order={2} style={{ fontSize: '20px' }}>
                Fluxo: {currentFlow?.name}
              </Title>
            </Group>
            
            <Button 
              leftSection={<IconPlus size={16} />} 
              onClick={() => handleOpenTaskModal(null)} 
              radius={0}
              size="sm"
            >
              Criar Tarefa/Etapa
            </Button>
          </Group>

          {/* Main Layout Grid mimicking Project detail screen */}
          <Group align="stretch" style={{ flex: 1, overflow: 'hidden' }} wrap="nowrap" gap="md">
            
            {/* Left Column - Description and Timeline visualizer */}
            <Stack style={{ flex: 2, overflow: 'hidden' }} gap="sm">
              
              {/* Accordion Description Card */}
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
                  <Group justify="space-between" wrap="nowrap">
                    <Group gap="xs">
                      <Title order={5} style={{ fontSize: '13px' }}>Descrição do Fluxo</Title>
                    </Group>
                    <Group gap={4}>
                      {descriptionExpanded && !isEditingDescription && (
                        <ActionIcon 
                          variant="subtle" 
                          size="sm" 
                          title="Editar Descrição"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTempDescription(currentFlow?.description || '');
                            setIsEditingDescription(true);
                          }}
                        >
                          <IconEdit size={16} />
                        </ActionIcon>
                      )}
                      <ActionIcon variant="subtle" size="sm">
                        {descriptionExpanded ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
                      </ActionIcon>
                    </Group>
                  </Group>
                </Box>

                {descriptionExpanded && (
                  <Box p="sm">
                    {isEditingDescription ? (
                      <Box style={{ position: 'relative' }}>
                        <Textarea
                          placeholder="Digite a descrição detalhada para este fluxo..."
                          value={tempDescription}
                          onChange={(e) => setTempDescription(e.currentTarget.value)}
                          autosize
                          minRows={3}
                          radius={0}
                          styles={{ input: { paddingBottom: '40px' } }}
                        />
                        <Group gap="xs" style={{ position: 'absolute', bottom: 8, right: 8, zIndex: 10 }}>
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
                            onClick={async () => {
                              if (currentFlow) {
                                await updateDoc(doc(db, getColName('flows'), currentFlow.id), {
                                  description: tempDescription
                                });
                              }
                              setIsEditingDescription(false);
                            }}
                          >
                            <IconCheck size={16} />
                          </ActionIcon>
                        </Group>
                      </Box>
                    ) : (
                      <Box>
                        <Text size="sm" style={{ whiteSpace: 'pre-line', fontSize: '13px' }}>
                          {currentFlow?.description || 'Nenhuma descrição inserida para este fluxo.'}
                        </Text>
                      </Box>
                    )}
                  </Box>
                )}
              </Paper>

              {/* Dynamic Day-Sequence Timeline */}
              <Paper shadow="sm" withBorder radius={0} style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <Box p="xs" style={{ flex: 1, overflow: 'hidden' }}>
                  <FlowTimeline 
                    tasks={currentFlowTasks}
                    onTaskClick={(task) => handleOpenTaskModal(task)}
                    flowId={selectedFlowId}
                  />
                </Box>
              </Paper>
            </Stack>

            {/* Right Column - Tasks structured panel list (No comments, as mandated) */}
            <Paper shadow="sm" withBorder radius={0} style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <Box 
                p="xs" 
                style={{ 
                  borderBottom: '1px solid var(--mantine-color-default-border)', 
                  backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-6)' : 'var(--mantine-color-gray-0)' 
                }}
              >
                <Group justify="space-between">
                  <Text fw={700} size="sm">Lista de Etapas ({currentFlowTasks.length})</Text>
                </Group>
              </Box>

              <ScrollArea style={{ flex: 1 }} p="xs">
                <Stack gap="xs">
                  {currentFlowTasks.map((t) => {
                    return (
                      <Paper key={t.id} p="xs" withBorder radius={0} className="hover-light-bg">
                        <Group justify="space-between" align="flex-start" wrap="nowrap">
                          <Box style={{ flex: 1, minWidth: 0 }}>
                            <Text fw={700} size="sm" style={{ cursor: 'pointer' }} onClick={() => handleOpenTaskModal(t)}>
                              {t.title}
                            </Text>
                            
                            <Text size="xs" c="dimmed" lineClamp={2} mt={2}>
                              {t.description || 'Sem descrição.'}
                            </Text>

                            <Group gap={4} mt="xs" wrap="wrap">
                              <Badge size="xs" color="indigo" radius={0}>
                                Dia {t.startDay} ao {t.endDay}
                              </Badge>
                            </Group>
                          </Box>

                          <Group gap={2} style={{ flexShrink: 0 }}>
                            <ActionIcon 
                              variant="subtle" 
                              size="sm" 
                              onClick={() => handleOpenTaskModal(t)}
                              title="Editar etapa"
                            >
                              <IconEdit size={14} />
                            </ActionIcon>
                            <ActionIcon 
                              variant="subtle" 
                              color="red" 
                              size="sm" 
                              onClick={() => handleDeleteTask(t.id)}
                              title="Excluir etapa"
                            >
                              <IconTrash size={14} />
                            </ActionIcon>
                          </Group>
                        </Group>
                      </Paper>
                    );
                  })}

                  {currentFlowTasks.length === 0 && (
                    <Text size="xs" c="dimmed" ta="center" py="lg" fs="italic">
                      Nenhuma etapa cadastrada neste fluxo.
                    </Text>
                  )}
                </Stack>
              </ScrollArea>
            </Paper>

          </Group>
        </Stack>
      )}

      {/* ────────────────────────────────────────────────────────
          MODAL 1: CRIAR OU EDITAR FLUXO (FLOW)
         ──────────────────────────────────────────────────────── */}
      <Modal 
        opened={flowModalOpened} 
        onClose={() => setFlowModalOpened(false)} 
        title={editingFlow ? "Editar Fluxo de Trabalho" : "Criar Novo Fluxo de Trabalho"}
        radius={0}
        size="md"
      >
        <Stack gap="sm">
          <TextInput
            label="Nome do Fluxo"
            placeholder="Ex: Processo de Dispensa de Licitação"
            required
            radius={0}
            value={flowName}
            onChange={(e) => setFlowName(e.currentTarget.value)}
          />

          <Textarea
            label="Descrição do Fluxo"
            placeholder="Descreva o propósito geral deste fluxo de trabalho padronizado..."
            minRows={3}
            radius={0}
            value={flowDescription}
            onChange={(e) => setFlowDescription(e.currentTarget.value)}
          />

          <Group justify="flex-end" mt="md">
            <Button variant="default" radius={0} onClick={() => setFlowModalOpened(false)}>
              Cancelar
            </Button>
            <Button radius={0} onClick={handleSaveFlow} disabled={!flowName.trim()}>
              {editingFlow ? "Salvar Alterações" : "Criar e Abrir Fluxo"}
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* ────────────────────────────────────────────────────────
          MODAL 2: CRIAR OU EDITAR ETAPA DO FLUXO (FLOW TASK)
         ──────────────────────────────────────────────────────── */}
      <Modal
        opened={taskModalOpened}
        onClose={() => setTaskModalOpened(false)}
        title={editingTask ? "Editar Etapa de Processo do Fluxo" : "Criar Nova Etapa no Fluxo"}
        radius={0}
        size="md"
      >
        <Stack gap="sm">
          <Select
            label="Fluxo Associado"
            placeholder="Selecione o fluxo do processo"
            required
            data={flows.map(f => ({ value: f.id, label: f.name }))}
            value={taskFlowId}
            onChange={(val) => setTaskFlowId(val || '')}
            radius={0}
            searchable
          />

          <TextInput
            label="Título da Etapa"
            placeholder="Ex: Confecção de ETP"
            required
            radius={0}
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.currentTarget.value)}
          />

          <Textarea
            label="Descrição da Etapa"
            placeholder="Insira detalhes das diretrizes ou checklist desta etapa..."
            minRows={2}
            radius={0}
            value={taskDescription}
            onChange={(e) => setTaskDescription(e.currentTarget.value)}
          />

          {/* Sequential days: two number fields as strictly requested */}
          <Group grow>
            <NumberInput
              label="Dia de Início (Número sequencial)"
              description="Ex: 1 para o primeiro dia do processo"
              required
              min={1}
              value={taskStartDay}
              onChange={(val) => setTaskStartDay(typeof val === 'number' ? val : 1)}
              radius={0}
            />

            <NumberInput
              label="Dia de Término (Número sequencial)"
              description="Ex: 5 para finalizar no quinto dia"
              required
              min={1}
              value={taskEndDay}
              onChange={(val) => setTaskEndDay(typeof val === 'number' ? val : 5)}
              radius={0}
            />
          </Group>

          <Group justify="flex-end" mt="md">
            <Button variant="default" radius={0} onClick={() => setTaskModalOpened(false)}>
              Cancelar
            </Button>
            <Button radius={0} onClick={handleSaveTask} disabled={!taskTitle.trim() || !taskFlowId}>
              {editingTask ? "Salvar Alterações" : "Adicionar ao Fluxo"}
            </Button>
          </Group>
        </Stack>
      </Modal>

    </Box>
  );
}

// Internal custom helper for aesthetic scroll layout matching Mantine styles
function ScrollViewAndFadePanel({ children }: { children: ReactNode }) {
  return (
    <Box style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <ScrollArea style={{ flex: 1 }} p="md">
        {children}
      </ScrollArea>
    </Box>
  );
}
