import { useState, useMemo, useEffect } from 'react';
import { 
  Box, 
  Group, 
  Text, 
  useMantineColorScheme,
  Paper,
  Title,
  ScrollArea,
  Badge,
  Stack
} from '@mantine/core';
import { 
  IconLayoutDashboard,
  IconAlertCircle,
  IconHistory,
  IconMessage2
} from '@tabler/icons-react';
import { dayjs, getNowSP, formatDateTimeSP } from '../utils';
import { Project, Task, Tag, ProjectComment } from '../types';
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';
import { collection, query, onSnapshot } from 'firebase/firestore';
import GanttChart from './GanttChart';

interface DashboardProps {
  projects: Project[];
  tasks: Task[];
  comments: ProjectComment[];
  onTaskClick?: (task: Task) => void;
  onProjectClick?: (projectId: string) => void;
  userId: string;
}

export default function Dashboard({ projects, tasks, comments, onTaskClick, onProjectClick, userId }: DashboardProps) {
  const env = useDbEnv();
  const { colorScheme } = useMantineColorScheme();
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);

  const overdueTasks = useMemo(() => {
    const now = getNowSP();
    const nonArchivedProjectIds = new Set(
      projects.filter(p => p.archived !== true).map(p => p.id)
    );
    return tasks.filter(t => t.progress < 100 && t.endDate.toDate() < now && nonArchivedProjectIds.has(t.projectId));
  }, [tasks, projects]);

  const recentUpdates = useMemo(() => {
    const fiveDaysAgo = dayjs().subtract(5, 'days').toDate();
    const nonArchivedProjectIds = new Set(
      projects.filter(p => p.archived !== true).map(p => p.id)
    );
    return comments
      .filter(c => c.createdAt.toDate() >= fiveDaysAgo && nonArchivedProjectIds.has(c.projectId))
      .sort((a, b) => b.createdAt.toDate().getTime() - a.createdAt.toDate().getTime());
  }, [comments, projects]);

  useEffect(() => {
    if (!userId) return;
    const q = query(
      collection(db, getColName('tags'))
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setAvailableTags(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Tag)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'tags'));
    return unsubscribe;
  }, [userId, env]);

  return (
    <Box style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, overflow: 'hidden' }}>
      {/* Dashboard Title Header */}
      <Paper p="sm" shadow="xs" withBorder radius={0} mb="xs">
        <Group justify="space-between">
          <Group gap="xs">
            <IconLayoutDashboard size={22} color="var(--mantine-color-blue-6)" />
            <Title order={3}>Dashboard</Title>
          </Group>
        </Group>
      </Paper>

      {/* Main Content Area with Gantt Diagram and Sidebar */}
      <Group align="stretch" style={{ flex: 1, minHeight: 0, overflow: 'hidden' }} wrap="nowrap" gap="md">
        {/* Timeline Gantt Module (3/4) */}
        <Box style={{ flex: 3, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
          <GanttChart
            tasks={tasks}
            projects={projects}
            tags={availableTags}
            onTaskClick={onTaskClick}
            onProjectClick={onProjectClick}
            mode="categorized"
            allowModeSwitch={false}
            initialGroupBy="project"
            initialDaysToShow={15}
            initialShowCompleted={true}
            allowFlowFilter={true}
          />
        </Box>

        {/* Sidebar (1/4) */}
        <Box style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '16px', overflow: 'hidden', minHeight: 0 }}>
          {/* Overdue Tasks Section */}
          <Paper withBorder radius={0} style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
            <Box p="xs" style={{ borderBottom: '1px solid var(--mantine-color-default-border)', backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-7)' : 'var(--mantine-color-gray-0)' }}>
              <Group gap="xs">
                <IconAlertCircle size={18} color="var(--mantine-color-red-6)" />
                <Text fw={700} size="sm">Tarefas Atrasadas</Text>
                <Badge color="red" size="xs" variant="filled" radius={0} styles={{ label: { color: '#ffffff' } }}>{overdueTasks.length}</Badge>
              </Group>
            </Box>
            <ScrollArea style={{ flex: 1, minHeight: 0 }} p="xs" type="auto">
              <Stack gap="xs">
                {overdueTasks.length > 0 ? (
                  overdueTasks.map(task => (
                    <Paper key={task.id} p="xs" withBorder radius={0} style={{ cursor: 'pointer' }} onClick={() => onTaskClick?.(task)}>
                      <Text fw={600} size="sm" truncate>{task.title}</Text>
                      <Group justify="space-between" mt={4}>
                        <Text size="xs" c="red" fw={500}>
                          {formatDateTimeSP(task.endDate, 'DD/MM/YYYY')}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {projects.find(p => p.id === task.projectId)?.name}
                        </Text>
                      </Group>
                    </Paper>
                  ))
                ) : (
                  <Text size="xs" c="dimmed" ta="center" py="xl">Nenhuma tarefa atrasada.</Text>
                )}
              </Stack>
            </ScrollArea>
          </Paper>

          {/* Recent Updates Section */}
          <Paper withBorder radius={0} style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
            <Box p="xs" style={{ borderBottom: '1px solid var(--mantine-color-default-border)', backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-7)' : 'var(--mantine-color-gray-0)' }}>
              <Group gap="xs">
                <IconHistory size={18} color="var(--mantine-color-blue-6)" />
                <Text fw={700} size="sm">Últimas Atualizações (5d)</Text>
              </Group>
            </Box>
            <ScrollArea style={{ flex: 1, minHeight: 0 }} p="xs" type="auto">
              <Stack gap="xs">
                {recentUpdates.length > 0 ? (
                  recentUpdates.map(comment => (
                    <Paper key={comment.id} p="xs" withBorder radius={0} bg={comment.isSystem ? (colorScheme === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)') : 'transparent'}>
                      <Group gap={6} mb={4} wrap="nowrap">
                        <IconMessage2 size={12} color="gray" />
                        <Text size="xs" fw={700} truncate>{comment.userName}</Text>
                        <Text size="10px" c="dimmed" style={{ marginLeft: 'auto' }}>
                          {formatDateTimeSP(comment.createdAt, 'DD/MM')}
                        </Text>
                      </Group>
                      <Text size="xs" lineClamp={2} style={{ fontStyle: comment.isSystem ? 'italic' : 'normal' }}>
                        {comment.text}
                      </Text>
                      <Text size="10px" c="dimmed" mt={4} ta="right">
                        {projects.find(p => p.id === comment.projectId)?.name}
                      </Text>
                    </Paper>
                  ))
                ) : (
                  <Text size="xs" c="dimmed" ta="center" py="xl">Sem atualizações recentes.</Text>
                )}
              </Stack>
            </ScrollArea>
          </Paper>
        </Box>
      </Group>

      <style dangerouslySetInnerHTML={{ __html: `
        .gantt-task-block:hover {
          filter: brightness(1.1);
          transform: translateY(-1px);
          z-index: 10;
        }
      `}} />
    </Box>
  );
}
