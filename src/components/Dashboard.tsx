import { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Box, 
  Group, 
  Text, 
  ActionIcon, 
  Button, 
  Tooltip,
  useMantineColorScheme,
  Divider,
  SegmentedControl,
  Paper,
  Title,
  ScrollArea,
  Badge,
  Stack,
  Anchor
} from '@mantine/core';
import { 
  IconChevronLeft, 
  IconChevronRight, 
  IconCalendarEvent,
  IconPlus,
  IconMinus,
  IconLayoutDashboard,
  IconFolder,
  IconTags,
  IconUser,
  IconSettings,
  IconAlertCircle,
  IconHistory,
  IconMessage2
} from '@tabler/icons-react';
import { dayjs, getNowSP, formatDateTimeSP } from '../utils';
import { Project, Task, Tag, ProjectComment } from '../types';
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { getContrastColor } from '../utils';

interface DashboardProps {
  projects: Project[];
  tasks: Task[];
  comments: ProjectComment[];
  onTaskClick?: (task: Task) => void;
  onProjectClick?: (projectId: string) => void;
  userId: string;
}

const BASE_ROW_HEIGHT = 60;

export default function Dashboard({ projects, tasks, comments, onTaskClick, onProjectClick, userId }: DashboardProps) {
  const env = useDbEnv();
  const { colorScheme } = useMantineColorScheme();
  const [viewMode, setViewMode] = useState<'process' | 'tag'>('process');
  const [centerDate, setCenterDate] = useState(dayjs().startOf('day'));
  const [columnCount, setColumnCount] = useState(15);
  const containerRef = useRef<HTMLDivElement>(null);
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

  const { days, windowStart, windowEnd } = useMemo(() => {
    const half = Math.floor(columnCount / 2);
    const start = centerDate.subtract(half, 'days');
    const end = start.add(columnCount - 1, 'days').endOf('day');
    const daysArr = [];
    for (let i = 0; i < columnCount; i++) {
      daysArr.push(start.add(i, 'days'));
    }
    return { 
      days: daysArr, 
      windowStart: start.valueOf(), 
      windowEnd: end.valueOf() 
    };
  }, [centerDate, columnCount]);

  const windowDuration = windowEnd - windowStart;

  const handlePrev = () => setCenterDate(prev => prev.subtract(1, 'day'));
  const handleNext = () => setCenterDate(prev => prev.add(1, 'day'));
  const handleToday = () => setCenterDate(dayjs().startOf('day'));
  
  const handleZoomIn = () => setColumnCount(prev => Math.max(5, prev - 2));
  const handleZoomOut = () => setColumnCount(prev => Math.min(60, prev + 5));

  // Grouping and Overlap Logic
  const rows = useMemo(() => {
    const groups: { [key: string]: { name: string, tasks: Task[] } } = {};

    const activeProjects = projects.filter(p => p.archived !== true);
    const activeProjectIds = new Set(activeProjects.map(p => p.id));
    const activeTasks = tasks.filter(t => activeProjectIds.has(t.projectId));

    const resolveTagName = (tagIdentifier: string) => {
      const found = availableTags.find(t => t.id === tagIdentifier || t.name === tagIdentifier);
      return found ? found.name : tagIdentifier;
    };

    if (viewMode === 'process') {
      activeProjects.forEach(p => {
        groups[p.id] = { name: p.name, tasks: activeTasks.filter(t => t.projectId === p.id) };
      });
    } else {
      activeTasks.forEach(t => {
        const tTags = t.tags || [];
        if (tTags.length === 0 || tTags.every(tag => !tag || tag.trim() === '')) {
          // No tags
          if (!groups['no-tag']) {
            groups['no-tag'] = { name: 'Sem Etiquetas', tasks: [] };
          }
          groups['no-tag'].tasks.push(t);
        } else {
          tTags.forEach(tagIdent => {
            if (!tagIdent || tagIdent.trim() === '') return;
            const resolvedName = resolveTagName(tagIdent);
            if (!groups[resolvedName]) {
              groups[resolvedName] = { name: resolvedName, tasks: [] };
            }
            if (!groups[resolvedName].tasks.some(existingTask => existingTask.id === t.id)) {
              groups[resolvedName].tasks.push(t);
            }
          });
        }
      });
    }

    return Object.entries(groups).map(([id, group]) => {
      // Filter tasks to only those visible in the current window
      const visibleTasks = group.tasks.filter(task => {
        const start = dayjs(task.startDate.toDate()).startOf('day').toDate().getTime();
        const end = dayjs(task.endDate.toDate()).endOf('day').toDate().getTime();
        return !(end < windowStart || start > windowEnd);
      });

      // Sort visible tasks by start date
      const sortedTasks = [...visibleTasks].sort((a, b) => a.startDate.toDate().getTime() - b.startDate.toDate().getTime());

      // Pack non-overlapping tasks into minimum lanes
      const lanes: Task[][] = [];
      sortedTasks.forEach(task => {
        let placed = false;
        const taskStart = dayjs(task.startDate.toDate()).startOf('day').toDate().getTime();
        for (let i = 0; i < lanes.length; i++) {
          const lastTaskInLane = lanes[i][lanes[i].length - 1];
          const lastEnd = dayjs(lastTaskInLane.endDate.toDate()).endOf('day').toDate().getTime();
          if (taskStart >= lastEnd) {
            lanes[i].push(task);
            placed = true;
            break;
          }
        }
        if (!placed) {
          lanes.push([task]);
        }
      });

      return {
        id,
        name: group.name,
        lanes,
        numLanes: Math.max(1, lanes.length)
      };
    });
  }, [viewMode, projects, tasks, windowStart, windowEnd, availableTags]);

  return (
    <Box style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, overflow: 'hidden' }}>
      {/* Header / Controls */}
      <Paper p="md" shadow="xs" withBorder radius={0} mb="md">
        <Group justify="space-between">
          <Group>
            <IconLayoutDashboard size={24} color="var(--mantine-color-blue-6)" />
            <Title order={3}>Dashboard</Title>
          </Group>
          <SegmentedControl 
            value={viewMode}
            onChange={(val: any) => setViewMode(val)}
            data={[
              { label: 'Por Processo', value: 'process' },
              { label: 'Por Etiqueta', value: 'tag' }
            ]}
            radius={0}
          />
        </Group>

        <Divider my="md" />

        <Group justify="space-between">
          <Group gap="xs">
            <Group gap={4}>
              <ActionIcon variant="subtle" onClick={handlePrev}>
                <IconChevronLeft size={18} />
              </ActionIcon>
              <Button variant="light" size="compact-xs" onClick={handleToday} leftSection={<IconCalendarEvent size={14} />}>
                Hoje
              </Button>
              <ActionIcon variant="subtle" onClick={handleNext}>
                <IconChevronRight size={18} />
              </ActionIcon>
            </Group>
            
            <Divider orientation="vertical" />
            
            <Group gap={4}>
              <ActionIcon variant="subtle" onClick={handleZoomOut}>
                <IconMinus size={18} />
              </ActionIcon>
              <Text size="xs" fw={500} w={40} ta="center">{columnCount}d</Text>
              <ActionIcon variant="subtle" onClick={handleZoomIn}>
                <IconPlus size={18} />
              </ActionIcon>
            </Group>
          </Group>
          
          <Text size="sm" fw={600}>
            {days[0].format('DD/MM/YYYY')} - {days[columnCount - 1].format('DD/MM/YYYY')}
          </Text>
        </Group>
      </Paper>

      {/* Main Content Area with Sidebar */}
      <Group align="stretch" style={{ flex: 1, minHeight: 0, overflow: 'hidden' }} wrap="nowrap" gap="md">
        {/* Timeline Grid (3/4) */}
        <Paper style={{ flex: 3, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }} withBorder radius={0}>
          {/* Scrollable Area containing both Header and Body to ensure alignment */}
          <ScrollArea style={{ flex: 1, minHeight: 0 }} type="auto" offsetScrollbars>
            <Box style={{ position: 'relative', width: '100%', minWidth: Math.max(700, columnCount * 45 + 180) }}>
              {/* Grid Header - Sticky at top */}
              <Box style={{ 
                display: 'flex', 
                borderBottom: '1px solid var(--mantine-color-default-border)', 
                zIndex: 20, 
                position: 'sticky', 
                top: 0,
                backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-7)' : 'white'
              }}>
                <Box style={{ 
                  width: 180, 
                  flexShrink: 0, 
                  borderRight: '1px solid var(--mantine-color-default-border)', 
                  backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-8)' : 'var(--mantine-color-gray-0)', 
                  padding: '8px 12px',
                  position: 'sticky',
                  left: 0,
                  zIndex: 25
                }}>
                  <Text size="xs" fw={700} tt="uppercase" c="dimmed">
                    {viewMode === 'process' ? 'Processo / Projeto' : 'Etiqueta'}
                  </Text>
                </Box>
                <Box style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${columnCount}, 1fr)` }}>
                  {days.map((day, idx) => {
                    const isToday = day.isSame(dayjs(), 'day');
                    return (
                      <Box key={idx} style={{ 
                        padding: '8px 2px', 
                        textAlign: 'center',
                        borderRight: idx < columnCount - 1 ? '1px solid var(--mantine-color-default-border)' : 'none',
                        backgroundColor: isToday ? (colorScheme === 'dark' ? 'rgba(34, 139, 230, 0.15)' : 'rgba(34, 139, 230, 0.05)') : 'transparent',
                        minWidth: 0,
                        overflow: 'hidden'
                      }}>
                        <Text size="xs" fw={700} c={isToday ? 'blue' : undefined} truncate>
                          {day.format('ddd').toUpperCase()}
                        </Text>
                        <Text size="xs" c="dimmed" truncate>
                          {day.format('DD/MM')}
                        </Text>
                      </Box>
                    );
                  })}
                </Box>
              </Box>

              {/* Grid Body */}
              <Box style={{ position: 'relative' }}>
                {/* Vertical Grid Lines */}
                <Box style={{ 
                  position: 'absolute', 
                  top: 0, 
                  left: 180, 
                  right: 0, 
                  bottom: 0, 
                  display: 'grid', 
                  gridTemplateColumns: `repeat(${columnCount}, 1fr)`,
                  pointerEvents: 'none',
                  zIndex: 1
                }}>
                  {days.map((_, idx) => (
                    <Box key={idx} style={{ 
                      borderRight: idx < columnCount - 1 ? '1px solid var(--mantine-color-default-border)' : 'none',
                      opacity: 0.3
                    }} />
                  ))}
                </Box>

                {/* Rows */}
                {rows.map((row) => {
                  const laneHeight = BASE_ROW_HEIGHT / 2;
                  const rowHeight = Math.max(BASE_ROW_HEIGHT, row.numLanes * laneHeight);
                  
                  return (
                    <Box key={row.id} style={{ display: 'flex', borderBottom: '1px solid var(--mantine-color-default-border)', minHeight: rowHeight, position: 'relative', zIndex: 2 }}>
                      {/* Row Label */}
                      <Box style={{ 
                        width: 180, 
                        flexShrink: 0, 
                        borderRight: '1px solid var(--mantine-color-default-border)', 
                        padding: '8px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-6)' : 'white',
                        position: 'sticky',
                        left: 0,
                        zIndex: 10
                      }}>
                      <Group gap="xs" wrap="nowrap" align="flex-start">
                        <Box mt={3}>
                          {viewMode === 'process' ? <IconFolder size={16} color="gray" /> : <IconTags size={16} color="gray" />}
                        </Box>
                        {viewMode === 'process' ? (
                          <Anchor 
                            size="sm" 
                            fw={600} 
                            onClick={() => onProjectClick?.(row.id)}
                            underline="hover"
                            style={{ cursor: 'pointer', lineHeight: 1.2 }}
                          >
                            {row.name}
                          </Anchor>
                        ) : (
                          <Text size="sm" fw={600} style={{ lineHeight: 1.2 }}>{row.name}</Text>
                        )}
                      </Group>
                    </Box>

                    {/* Row Content (Tasks) */}
                    <Box style={{ flex: 1, position: 'relative', height: rowHeight }}>
                      {row.lanes.map((lane, laneIdx) => {
                        const laneHeightPct = 100 / row.numLanes;
                        const laneTopPct = laneIdx * laneHeightPct;

                        return lane.map(task => {
                          const start = dayjs(task.startDate.toDate()).startOf('day').toDate().getTime();
                          const end = dayjs(task.endDate.toDate()).endOf('day').toDate().getTime();

                          // Skip if task is completely outside window
                          if (end < windowStart || start > windowEnd) return null;

                          const visibleStart = Math.max(start, windowStart);
                          const visibleEnd = Math.min(end, windowEnd);

                          const left = ((visibleStart - windowStart) / windowDuration) * 100;
                          const width = ((visibleEnd - visibleStart) / windowDuration) * 100;

                          const isCompleted = task.progress === 100;
                          const isOverdue = !isCompleted && dayjs(task.endDate.toDate()).isBefore(dayjs().tz('America/Sao_Paulo'), 'day');
                          
                          let statusColor = 'blue';
                          if (isCompleted) statusColor = 'green';
                          else if (isOverdue) statusColor = 'red';

                          return (
                            <Tooltip 
                              key={task.id} 
                              multiline 
                              w={300} 
                              withArrow 
                              label={
                                <Stack gap={4} p={4}>
                                  <Text fw={700} size="sm">{task.title}</Text>
                                  <Text size="xs" c="dimmed">
                                    {formatDateTimeSP(task.startDate, 'DD/MM/YYYY')} - {formatDateTimeSP(task.endDate, 'DD/MM/YYYY')}
                                  </Text>
                                  {task.description && (
                                    <Text size="xs" lineClamp={3} style={{ fontStyle: 'italic' }}>
                                      {task.description}
                                    </Text>
                                  )}
                                  {task.tags && task.tags.length > 0 && (
                                    <Group gap={4} mt={4}>
                                      {task.tags.map(tagName => {
                                        const tag = availableTags.find(t => t.name === tagName || t.id === tagName);
                                        return (
                                          <Badge 
                                            key={tagName} 
                                            size="xs" 
                                            variant="filled" 
                                            color={tag?.color || 'blue'}
                                            radius={0}
                                            leftSection={
                                              tag?.type === 'user' ? <IconUser size={10} /> : 
                                              tag?.type === 'process' ? <IconSettings size={10} /> : 
                                              null
                                            }
                                            styles={{
                                              label: { color: getContrastColor(tag?.color || '#228be6') }
                                            }}
                                          >
                                            {tag?.name || tagName}
                                          </Badge>
                                        );
                                      })}
                                    </Group>
                                  )}
                                </Stack>
                              }
                            >
                              <Box
                                onClick={() => onTaskClick?.(task)}
                                style={{
                                  position: 'absolute',
                                  top: `${laneIdx * (rowHeight / row.numLanes) + 3}px`,
                                  height: `${(rowHeight / row.numLanes) - 6}px`,
                                  left: `${left}%`,
                                  width: `${width}%`,
                                  minWidth: '35px',
                                  backgroundColor: colorScheme === 'dark' ? `var(--mantine-color-${statusColor}-8)` : `var(--mantine-color-${statusColor}-6)`,
                                  borderRadius: '0px',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  padding: '0 8px',
                                  overflow: 'hidden',
                                  boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                                  zIndex: 5,
                                  transition: 'transform 0.1s ease, filter 0.1s ease',
                                }}
                                className="dashboard-task-block"
                              >
                                <Text size="10px" fw={700} c="white" truncate>
                                  {task.title}
                                </Text>
                              </Box>
                            </Tooltip>
                          );
                        });
                      })}
                    </Box>
                  </Box>
                );
              })}
            </Box>
          </Box>
        </ScrollArea>
      </Paper>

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
        .dashboard-task-block:hover {
          filter: brightness(1.1);
          transform: translateY(-1px);
          z-index: 10;
        }
      `}} />
    </Box>
  );
}
