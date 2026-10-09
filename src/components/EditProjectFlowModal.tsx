import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  Table,
  Button,
  Group,
  Stack,
  Text,
  NumberInput,
  Badge,
  Paper,
  ScrollArea,
  Tooltip,
  Alert,
  useMantineColorScheme
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { IconRotateClockwise, IconDeviceFloppy, IconGitBranch, IconAlertCircle } from '@tabler/icons-react';
import dayjs from 'dayjs';
import { Task, Flow } from '../types';

export interface FlowTaskEditRow {
  id: string;
  title: string;
  originalStartDate: Date;
  originalEndDate: Date;
  originalDuration: number;
  startDate: Date;
  endDate: Date;
  duration: number;
}

interface EditProjectFlowModalProps {
  opened: boolean;
  onClose: () => void;
  projectId: string;
  projectName?: string;
  tasks: Task[];
  flows: Flow[];
  onSave: (updatedTasks: { id: string; startDate: Date; endDate: Date }[]) => Promise<void>;
}

export default function EditProjectFlowModal({
  opened,
  onClose,
  projectId,
  projectName,
  tasks,
  flows,
  onSave
}: EditProjectFlowModalProps) {
  const { colorScheme } = useMantineColorScheme();
  const isDark = colorScheme === 'dark';

  const [rows, setRows] = useState<FlowTaskEditRow[]>([]);
  const [flowStartDate, setFlowStartDate] = useState<Date | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Filter and sort the tasks linked to the flow in this project
  const linkedTasks = useMemo(() => {
    if (!projectId) return [];
    const filtered = tasks.filter(t => t.projectId === projectId && (Boolean(t.isFlowTask) || Boolean(t.flowId) || Boolean(t.flowTaskId)));
    return [...filtered].sort((a, b) => {
      const sA = a.startDate?.toDate ? a.startDate.toDate().getTime() : 0;
      const sB = b.startDate?.toDate ? b.startDate.toDate().getTime() : 0;
      if (sA !== sB) return sA - sB;
      const eA = a.endDate?.toDate ? a.endDate.toDate().getTime() : 0;
      const eB = b.endDate?.toDate ? b.endDate.toDate().getTime() : 0;
      return eA - eB;
    });
  }, [tasks, projectId]);

  // Identify the flow name if available
  const flowName = useMemo(() => {
    const flowId = linkedTasks.find(t => t.flowId)?.flowId;
    if (flowId) {
      const found = flows.find(f => f.id === flowId);
      if (found) return found.name;
    }
    return 'Fluxo de Trabalho';
  }, [linkedTasks, flows]);

  // Initialize or reset rows whenever the modal opens
  useEffect(() => {
    if (opened) {
      const initialRows: FlowTaskEditRow[] = linkedTasks.map(t => {
        const s = t.startDate ? t.startDate.toDate() : new Date();
        const e = t.endDate ? t.endDate.toDate() : new Date();
        const dur = Math.max(1, dayjs(e).startOf('day').diff(dayjs(s).startOf('day'), 'day') + 1);
        return {
          id: t.id,
          title: t.title,
          originalStartDate: s,
          originalEndDate: e,
          originalDuration: dur,
          startDate: s,
          endDate: e,
          duration: dur
        };
      });
      setRows(initialRows);
      setFlowStartDate(initialRows[0]?.startDate || new Date());
    }
  }, [opened, linkedTasks]);

  // Handler for changing the initial date of the entire flow
  const handleFlowStartDateChange = (newDate: Date | null) => {
    if (!newDate) return;
    setFlowStartDate(newDate);

    setRows(prevRows => {
      if (prevRows.length === 0) return prevRows;
      const currentFirstStart = dayjs(prevRows[0].startDate).startOf('day');
      const targetFirstStart = dayjs(newDate).startOf('day');
      const deltaDays = targetFirstStart.diff(currentFirstStart, 'day');
      if (deltaDays === 0) return prevRows;

      return prevRows.map(r => ({
        ...r,
        startDate: dayjs(r.startDate).add(deltaDays, 'day').toDate(),
        endDate: dayjs(r.endDate).add(deltaDays, 'day').toDate(),
      }));
    });
  };

  // Handler for changing the duration of a specific task
  const handleDurationChange = (idx: number, val: number | string) => {
    const newDur = Math.max(1, Number(val) || 1);

    setRows(prevRows => {
      if (idx < 0 || idx >= prevRows.length) return prevRows;
      const nextRows = prevRows.map(r => ({ ...r }));
      const target = nextRows[idx];

      // 1. Maintain start date of the altered task
      const targetStart = dayjs(target.startDate).startOf('day');

      // 2. Recalculate end date of the altered task according to new duration
      const oldEndDay = dayjs(target.endDate).startOf('day');
      const newEnd = targetStart.add(newDur - 1, 'day').endOf('day');
      const newEndDay = newEnd.startOf('day');

      // Difference in days that this task's end date shifted
      const deltaDays = newEndDay.diff(oldEndDay, 'day');

      target.duration = newDur;
      target.endDate = newEnd.toDate();

      // 3. Adjust all subsequent tasks relative to the new end date of the altered task
      if (deltaDays !== 0) {
        for (let i = idx + 1; i < nextRows.length; i++) {
          const nextStart = dayjs(nextRows[i].startDate).add(deltaDays, 'day');
          const nextEnd = dayjs(nextRows[i].endDate).add(deltaDays, 'day');
          nextRows[i].startDate = nextStart.toDate();
          nextRows[i].endDate = nextEnd.toDate();
        }
      }

      return nextRows;
    });
  };

  // Reset to original dates before saving
  const handleReset = () => {
    const initialRows: FlowTaskEditRow[] = linkedTasks.map(t => {
      const s = t.startDate ? t.startDate.toDate() : new Date();
      const e = t.endDate ? t.endDate.toDate() : new Date();
      const dur = Math.max(1, dayjs(e).startOf('day').diff(dayjs(s).startOf('day'), 'day') + 1);
      return {
        id: t.id,
        title: t.title,
        originalStartDate: s,
        originalEndDate: e,
        originalDuration: dur,
        startDate: s,
        endDate: e,
        duration: dur
      };
    });
    setRows(initialRows);
    setFlowStartDate(initialRows[0]?.startDate || new Date());
  };

  // Check if any dates changed
  const hasChanges = useMemo(() => {
    return rows.some(r => {
      const sChanged = dayjs(r.startDate).format('YYYY-MM-DD') !== dayjs(r.originalStartDate).format('YYYY-MM-DD');
      const eChanged = dayjs(r.endDate).format('YYYY-MM-DD') !== dayjs(r.originalEndDate).format('YYYY-MM-DD');
      return sChanged || eChanged || r.duration !== r.originalDuration;
    });
  }, [rows]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const toUpdate = rows.map(r => ({
        id: r.id,
        startDate: r.startDate,
        endDate: r.endDate
      }));
      await onSave(toUpdate);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Group gap="xs">
          <IconGitBranch size={20} color={isDark ? 'var(--mantine-color-grape-4)' : 'var(--mantine-color-grape-6)'} />
          <Text fw={700} size="md">
            Editar Fluxo de Trabalho do Projeto
          </Text>
        </Group>
      }
      size="90%"
      radius={0}
      centered
      closeOnClickOutside={!isSaving}
    >
      <Stack gap="md">
        {/* Header summary and flow start date input */}
        <Paper
          p="sm"
          withBorder
          radius={0}
          style={{
            backgroundColor: isDark ? 'var(--mantine-color-dark-6)' : 'var(--mantine-color-gray-0)',
            borderColor: isDark ? 'var(--mantine-color-dark-4)' : 'var(--mantine-color-gray-3)'
          }}
        >
          <Group justify="space-between" align="flex-end" wrap="wrap" gap="md">
            <Stack gap={4}>
              <Group gap="xs">
                <Text size="sm" fw={600} c={isDark ? 'gray.2' : 'dark.7'}>
                  Fluxo Vinculado:
                </Text>
                <Badge color="grape" radius={0} variant="light">
                  {flowName}
                </Badge>
                <Badge color="blue" radius={0} variant="outline">
                  {rows.length} {rows.length === 1 ? 'tarefa' : 'tarefas'}
                </Badge>
              </Group>
              <Text size="xs" c="dimmed">
                Altere a data inicial do fluxo ou a duração de qualquer tarefa. Os novos prazos subsequentes serão recalculados automaticamente em cascata.
              </Text>
            </Stack>

            <Group gap="sm" align="flex-end">
              <DateInput
                label="Data Inicial do Fluxo (D1)"
                placeholder="Selecione a data inicial"
                value={flowStartDate}
                onChange={handleFlowStartDateChange}
                radius={0}
                locale="pt-br"
                size="sm"
                style={{ width: 190 }}
              />

              <Tooltip label="Restaurar prazos e durações originais">
                <Button
                  variant="default"
                  radius={0}
                  size="sm"
                  onClick={handleReset}
                  leftSection={<IconRotateClockwise size={16} />}
                  disabled={!hasChanges}
                >
                  Restaurar
                </Button>
              </Tooltip>
            </Group>
          </Group>
        </Paper>

        {/* Tasks Table */}
        <ScrollArea.Autosize mah={440}>
          <Table striped highlightOnHover withTableBorder withColumnBorders style={{ fontSize: 13 }}>
            <Table.Thead>
              <Table.Tr
                style={{
                  backgroundColor: isDark ? 'var(--mantine-color-dark-6)' : 'var(--mantine-color-gray-1)',
                  borderBottom: `2px solid ${isDark ? 'var(--mantine-color-dark-4)' : 'var(--mantine-color-gray-3)'}`
                }}
              >
                <Table.Th style={{ width: 40, textAlign: 'center', color: isDark ? 'var(--mantine-color-dark-0)' : 'var(--mantine-color-dark-8)' }}>#</Table.Th>
                <Table.Th style={{ minWidth: 200, color: isDark ? 'var(--mantine-color-dark-0)' : 'var(--mantine-color-dark-8)' }}>Tarefa</Table.Th>
                <Table.Th style={{ width: 110, textAlign: 'center', color: isDark ? 'var(--mantine-color-dark-0)' : 'var(--mantine-color-dark-8)' }}>Duração (dias)</Table.Th>
                <Table.Th style={{ width: 110, textAlign: 'center', color: isDark ? 'var(--mantine-color-dark-0)' : 'var(--mantine-color-dark-8)' }}>Início (Antes)</Table.Th>
                <Table.Th style={{ width: 110, textAlign: 'center', color: isDark ? 'var(--mantine-color-dark-0)' : 'var(--mantine-color-dark-8)' }}>Fim (Antes)</Table.Th>
                <Table.Th style={{ width: 125, textAlign: 'center', color: isDark ? 'var(--mantine-color-dark-0)' : 'var(--mantine-color-dark-8)' }}>Novo Início (Depois)</Table.Th>
                <Table.Th style={{ width: 125, textAlign: 'center', color: isDark ? 'var(--mantine-color-dark-0)' : 'var(--mantine-color-dark-8)' }}>Novo Fim (Depois)</Table.Th>
                <Table.Th style={{ width: 90, textAlign: 'center', color: isDark ? 'var(--mantine-color-dark-0)' : 'var(--mantine-color-dark-8)' }}>Variação</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((row, idx) => {
                const sOrigStr = dayjs(row.originalStartDate).format('DD/MM/YYYY');
                const eOrigStr = dayjs(row.originalEndDate).format('DD/MM/YYYY');
                const sNewStr = dayjs(row.startDate).format('DD/MM/YYYY');
                const eNewStr = dayjs(row.endDate).format('DD/MM/YYYY');

                const sChanged = sOrigStr !== sNewStr;
                const eChanged = eOrigStr !== eNewStr;
                const durChanged = row.duration !== row.originalDuration;
                const isRowModified = durChanged || sChanged || eChanged;

                // Shift delta in days of the start date
                const deltaStartDays = dayjs(row.startDate).startOf('day').diff(dayjs(row.originalStartDate).startOf('day'), 'day');
                const deltaEndDays = dayjs(row.endDate).startOf('day').diff(dayjs(row.originalEndDate).startOf('day'), 'day');

                return (
                  <Table.Tr
                    key={row.id}
                    style={{
                      backgroundColor: isRowModified
                        ? (isDark ? 'rgba(34, 139, 230, 0.18)' : 'rgba(34, 139, 230, 0.08)')
                        : undefined
                    }}
                  >
                    <Table.Td style={{ textAlign: 'center', fontWeight: 600, color: isDark ? 'var(--mantine-color-dark-2)' : 'var(--mantine-color-gray-6)' }}>
                      {idx + 1}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" fw={500} c={isDark ? 'gray.1' : 'dark.8'}>
                        {row.title}
                      </Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: 'center' }}>
                      <NumberInput
                        value={row.duration}
                        onChange={(val) => handleDurationChange(idx, val)}
                        min={1}
                        step={1}
                        radius={0}
                        size="xs"
                        styles={{
                          input: {
                            textAlign: 'center',
                            fontWeight: durChanged ? 700 : 500,
                            color: durChanged
                              ? (isDark ? 'var(--mantine-color-blue-3)' : 'var(--mantine-color-blue-8)')
                              : undefined,
                            borderColor: durChanged
                              ? (isDark ? 'var(--mantine-color-blue-5)' : 'var(--mantine-color-blue-6)')
                              : (isDark ? 'var(--mantine-color-dark-4)' : undefined),
                            backgroundColor: durChanged
                              ? (isDark ? 'rgba(34, 139, 230, 0.15)' : 'rgba(34, 139, 230, 0.06)')
                              : (isDark ? 'var(--mantine-color-dark-6)' : undefined)
                          }
                        }}
                      />
                    </Table.Td>
                    <Table.Td style={{ textAlign: 'center' }}>
                      <Text size="xs" c="dimmed">
                        {sOrigStr}
                      </Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: 'center' }}>
                      <Text size="xs" c="dimmed">
                        {eOrigStr}
                      </Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: 'center' }}>
                      <Text
                        size="sm"
                        fw={sChanged ? 700 : 400}
                        c={sChanged ? (isDark ? 'blue.4' : 'blue.7') : (isDark ? 'gray.3' : 'dark.7')}
                      >
                        {sNewStr}
                      </Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: 'center' }}>
                      <Text
                        size="sm"
                        fw={eChanged ? 700 : 400}
                        c={eChanged ? (isDark ? 'blue.4' : 'blue.7') : (isDark ? 'gray.3' : 'dark.7')}
                      >
                        {eNewStr}
                      </Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: 'center' }}>
                      {deltaStartDays !== 0 || deltaEndDays !== 0 ? (
                        <Badge
                          size="xs"
                          radius={0}
                          color={deltaEndDays > 0 ? 'blue' : 'orange'}
                          variant="light"
                        >
                          {deltaEndDays > 0 ? `+${deltaEndDays}d` : `${deltaEndDays}d`}
                        </Badge>
                      ) : durChanged ? (
                        <Badge size="xs" radius={0} color="grape" variant="light">
                          {row.duration > row.originalDuration ? `+${row.duration - row.originalDuration}d dur` : `${row.duration - row.originalDuration}d dur`}
                        </Badge>
                      ) : (
                        <Text size="xs" c="dimmed">
                          =
                        </Text>
                      )}
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </ScrollArea.Autosize>

        {/* Informative notice about changes */}
        {hasChanges && (
          <Alert
            icon={<IconAlertCircle size={16} />}
            color="blue"
            variant="light"
            radius={0}
            py="xs"
          >
            <Text size="xs" fw={500}>
              Prazos recalculados exibidos acima. As alterações só serão gravadas no banco de dados quando você clicar em <strong>"Salvar Alterações"</strong>.
            </Text>
          </Alert>
        )}

        {/* Footer actions */}
        <Group justify="flex-end" gap="sm" mt="xs">
          <Button variant="default" radius={0} onClick={onClose} disabled={isSaving}>
            Cancelar
          </Button>
          <Button
            color="blue"
            radius={0}
            onClick={handleSave}
            loading={isSaving}
            leftSection={<IconDeviceFloppy size={16} />}
          >
            Salvar Alterações
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
