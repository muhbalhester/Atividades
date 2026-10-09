import React, { useState, useMemo } from 'react';
import {
  Modal,
  Button,
  Group,
  Stack,
  Text,
  Paper,
  Badge,
  Alert,
  List,
  ThemeIcon,
  ScrollArea,
  useMantineColorScheme
} from '@mantine/core';
import { IconUnlink, IconCheck, IconTrash, IconInfoCircle } from '@tabler/icons-react';
import { Task, Flow } from '../types';

interface UnlinkProjectFlowModalProps {
  opened: boolean;
  onClose: () => void;
  projectId: string;
  projectName?: string;
  tasks: Task[];
  flows: Flow[];
  onUnlink: () => Promise<void>;
}

export default function UnlinkProjectFlowModal({
  opened,
  onClose,
  projectId,
  projectName,
  tasks,
  flows,
  onUnlink
}: UnlinkProjectFlowModalProps) {
  const { colorScheme } = useMantineColorScheme();
  const isDark = colorScheme === 'dark';

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter tasks linked to the flow in this project
  const linkedTasks = useMemo(() => {
    if (!projectId) return [];
    return tasks.filter(t => t.projectId === projectId && (Boolean(t.isFlowTask) || Boolean(t.flowId) || Boolean(t.flowTaskId)));
  }, [tasks, projectId]);

  const completedTasks = useMemo(() => {
    return linkedTasks.filter(t => t.progress === 100);
  }, [linkedTasks]);

  const pendingTasks = useMemo(() => {
    return linkedTasks.filter(t => t.progress !== 100);
  }, [linkedTasks]);

  // Identify flow name if available
  const flowName = useMemo(() => {
    const flowId = linkedTasks.find(t => t.flowId)?.flowId;
    if (flowId) {
      const found = flows.find(f => f.id === flowId);
      if (found) return found.name;
    }
    return 'Fluxo de Trabalho';
  }, [linkedTasks, flows]);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      await onUnlink();
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Group gap="xs">
          <IconUnlink size={20} color="var(--mantine-color-orange-filled)" />
          <Text fw={700} size="md">
            Desvincular Fluxo de Trabalho
          </Text>
        </Group>
      }
      radius={0}
      size="md"
      centered
      closeOnClickOutside={!isSubmitting}
    >
      <Stack gap="md">
        <Paper
          p="sm"
          withBorder
          radius={0}
          style={{
            backgroundColor: isDark ? 'var(--mantine-color-dark-6)' : 'var(--mantine-color-gray-0)',
            borderColor: isDark ? 'var(--mantine-color-dark-4)' : 'var(--mantine-color-gray-3)'
          }}
        >
          <Stack gap="xs">
            <Group gap="xs">
              <Text size="sm" fw={600} c={isDark ? 'gray.2' : 'dark.7'}>
                Projeto:
              </Text>
              <Text size="sm">{projectName || 'Projeto atual'}</Text>
            </Group>
            <Group gap="xs">
              <Text size="sm" fw={600} c={isDark ? 'gray.2' : 'dark.7'}>
                Fluxo Vinculado:
              </Text>
              <Badge color="grape" radius={0} variant="light">
                {flowName}
              </Badge>
              <Badge color="blue" radius={0} variant="outline">
                {linkedTasks.length} {linkedTasks.length === 1 ? 'tarefa no total' : 'tarefas no total'}
              </Badge>
            </Group>
          </Stack>
        </Paper>

        <Text size="sm">
          Ao desvincular o fluxo deste projeto, as seguintes regras serão aplicadas:
        </Text>

        <Stack gap="xs">
          {/* Card Tarefas Concluídas */}
          <Paper
            p="sm"
            withBorder
            radius={0}
            style={{
              borderColor: isDark ? 'var(--mantine-color-green-8)' : 'var(--mantine-color-green-3)',
              backgroundColor: isDark ? 'rgba(43, 138, 62, 0.12)' : 'rgba(43, 138, 62, 0.05)'
            }}
          >
            <Group justify="space-between" align="center" mb={completedTasks.length > 0 ? 6 : 0}>
              <Group gap="xs">
                <ThemeIcon size="sm" color="green" radius={0} variant="light">
                  <IconCheck size={14} />
                </ThemeIcon>
                <Text size="sm" fw={600} c={isDark ? 'green.3' : 'green.8'}>
                  Tarefas Concluídas ({completedTasks.length})
                </Text>
              </Group>
              <Badge color="green" radius={0} variant="light" size="xs">
                Permanecem como tarefas padrão
              </Badge>
            </Group>
            <Text size="xs" c="dimmed" mb={completedTasks.length > 0 ? 6 : 0}>
              Serão mantidas no projeto sem vínculo com o fluxo, podendo ser editadas livremente como tarefas padrão.
            </Text>
            {completedTasks.length > 0 && (
              <ScrollArea.Autosize mah={110} type="auto">
                <List size="xs" spacing={2} withPadding>
                  {completedTasks.map(t => (
                    <List.Item key={t.id}>
                      <Text size="xs" span>{t.title}</Text>
                    </List.Item>
                  ))}
                </List>
              </ScrollArea.Autosize>
            )}
          </Paper>

          {/* Card Tarefas Pendentes */}
          <Paper
            p="sm"
            withBorder
            radius={0}
            style={{
              borderColor: isDark ? 'var(--mantine-color-red-8)' : 'var(--mantine-color-red-3)',
              backgroundColor: isDark ? 'rgba(224, 49, 49, 0.12)' : 'rgba(224, 49, 49, 0.05)'
            }}
          >
            <Group justify="space-between" align="center" mb={pendingTasks.length > 0 ? 6 : 0}>
              <Group gap="xs">
                <ThemeIcon size="sm" color="red" radius={0} variant="light">
                  <IconTrash size={14} />
                </ThemeIcon>
                <Text size="sm" fw={600} c={isDark ? 'red.3' : 'red.8'}>
                  Tarefas Pendentes ({pendingTasks.length})
                </Text>
              </Group>
              <Badge color="red" radius={0} variant="light" size="xs">
                Serão excluídas
              </Badge>
            </Group>
            <Text size="xs" c="dimmed" mb={pendingTasks.length > 0 ? 6 : 0}>
              As tarefas vinculadas que não foram concluídas serão removidas definitivamente do projeto.
            </Text>
            {pendingTasks.length > 0 && (
              <ScrollArea.Autosize mah={110} type="auto">
                <List size="xs" spacing={2} withPadding>
                  {pendingTasks.map(t => (
                    <List.Item key={t.id}>
                      <Text size="xs" span>{t.title}</Text>
                    </List.Item>
                  ))}
                </List>
              </ScrollArea.Autosize>
            )}
          </Paper>
        </Stack>

        <Alert color="orange" icon={<IconInfoCircle size={16} />} radius={0} p="xs">
          <Text size="xs">
            Esta operação irá desvincular o fluxo do projeto. As tarefas pendentes removidas não poderão ser recuperadas.
          </Text>
        </Alert>

        <Group justify="flex-end" gap="sm" mt="xs">
          <Button variant="default" radius={0} onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            color="orange"
            radius={0}
            onClick={handleSubmit}
            loading={isSubmitting}
            leftSection={<IconUnlink size={16} />}
          >
            Confirmar Desvinculação
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
