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
  Stack,
  Badge
} from '@mantine/core';
import { 
  IconChevronLeft, 
  IconChevronRight, 
  IconCalendarEvent,
  IconPlus,
  IconMinus,
  IconUser,
  IconSettings,
  IconGitBranch,
  IconClipboardCheck
} from '@tabler/icons-react';
import { dayjs, formatDateTimeSP } from '../utils';
import { Task, Tag, Project } from '../types';
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { getContrastColor } from '../utils';

interface MyTasksTimelineProps {
  tasks: Task[];
  projects: Project[];
  onTaskClick?: (task: Task) => void;
  showCompleted: boolean;
  onToggleShowCompleted: (val: boolean) => void;
  targetDate?: Date | null;
  userId: string;
}

const ROW_HEIGHT = 48;
const LEFT_COL_WIDTH = 180;

export default function MyTasksTimeline({ 
  tasks, 
  projects, 
  onTaskClick, 
  showCompleted, 
  onToggleShowCompleted, 
  targetDate, 
  userId 
}: MyTasksTimelineProps) {
  const env = useDbEnv();
  const { colorScheme } = useMantineColorScheme();
  const [centerDate, setCenterDate] = useState(dayjs().startOf('day'));
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);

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

  // Update center date when targetDate prop changes
  useEffect(() => {
    if (targetDate) {
      setCenterDate(dayjs(targetDate).startOf('day'));
    }
  }, [targetDate]);

  const [columnCount, setColumnCount] = useState(11);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerHeight, setContainerHeight] = useState(0);

  // Track container height to calculate max rows without scrolling
  useEffect(() => {
    if (containerRef.current) {
      const updateHeight = () => {
        if (containerRef.current) {
          setContainerHeight(containerRef.current.clientHeight);
        }
      };
      updateHeight();
      window.addEventListener('resize', updateHeight);
      return () => window.removeEventListener('resize', updateHeight);
    }
  }, []);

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
  
  const handleZoomIn = () => setColumnCount(prev => Math.max(3, prev - 2));
  const handleZoomOut = () => setColumnCount(prev => Math.min(31, prev + 2));

  // Project map for quick lookup
  const projectMap = useMemo(() => {
    const map: Record<string, Project> = {};
    projects.forEach(p => {
      map[p.id] = p;
    });
    return map;
  }, [projects]);

  // Calculate task positions
  const taskPositions = useMemo(() => {
    const filteredTasks = showCompleted ? tasks : tasks.filter(t => t.progress < 100);
    
    return filteredTasks.map(task => {
      const start = dayjs(task.startDate.toDate()).startOf('day').toDate().getTime();
      const end = dayjs(task.endDate.toDate()).endOf('day').toDate().getTime();

      const isCompleted = task.progress === 100;
      const isOverdue = !isCompleted && dayjs(task.endDate.toDate()).isBefore(dayjs().tz('America/Sao_Paulo'), 'day');
      
      let statusColor = 'blue';
      if (isCompleted) statusColor = 'green';
      else if (isOverdue) statusColor = 'red';

      // Case 1: Task is entirely before the window
      if (end < windowStart) {
        return {
          task,
          left: '0%',
          width: '40px',
          isPlaceholder: true,
          direction: 'left' as const,
          statusColor
        };
      }

      // Case 2: Task is entirely after the window
      if (start > windowEnd) {
        return {
          task,
          left: 'calc(100% - 40px)',
          width: '40px',
          isPlaceholder: true,
          direction: 'right' as const,
          statusColor
        };
      }

      // Case 3: Task is at least partially within the window
      const visibleStart = Math.max(start, windowStart);
      const visibleEnd = Math.min(end, windowEnd);

      const left = ((visibleStart - windowStart) / windowDuration) * 100;
      const width = ((visibleEnd - visibleStart) / windowDuration) * 100;

      return {
        task,
        left: `${left}%`,
        width: `${width}%`,
        isClampedStart: start < windowStart,
        isClampedEnd: end > windowEnd,
        isPlaceholder: false,
        statusColor
      };
    });
  }, [tasks, windowStart, windowEnd, windowDuration, showCompleted]);

  // Calculate how many rows we can fit
  const headerHeight = 45;
  const availableHeight = containerHeight - headerHeight;
  const maxRowsWithoutScroll = Math.floor(availableHeight / ROW_HEIGHT);
  const displayRows = Math.max(taskPositions.length, Math.max(0, maxRowsWithoutScroll));

  return (
    <Box style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Controls */}
      <Group justify="space-between" p="xs" style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
        <Group gap="xs">
          <Group gap={4}>
            <ActionIcon variant="subtle" onClick={handlePrev} title="Voltar 1 dia">
              <IconChevronLeft size={18} />
            </ActionIcon>
            <Button variant="light" size="compact-xs" onClick={handleToday} leftSection={<IconCalendarEvent size={14} />}>
              Hoje
            </Button>
            <ActionIcon variant="subtle" onClick={handleNext} title="Avançar 1 dia">
              <IconChevronRight size={18} />
            </ActionIcon>
          </Group>
          
          <Divider orientation="vertical" />
          
          <Group gap={4}>
            <ActionIcon variant="subtle" onClick={handleZoomOut} title="Diminuir zoom (mais dias)">
              <IconMinus size={18} />
            </ActionIcon>
            <Text size="xs" fw={500} w={40} ta="center">{columnCount}d</Text>
            <ActionIcon variant="subtle" onClick={handleZoomIn} title="Aumentar zoom (menos dias)">
              <IconPlus size={18} />
            </ActionIcon>
          </Group>

          <Divider orientation="vertical" />

          <Button 
            variant="subtle" 
            size="compact-xs" 
            color={showCompleted ? 'blue' : 'gray'}
            onClick={() => onToggleShowCompleted(!showCompleted)}
          >
            {showCompleted ? 'Ocultar Concluídas' : 'Exibir Concluídas'}
          </Button>
        </Group>
        
        <Text size="sm" fw={600}>
          {days[0].format('DD/MM')} - {days[columnCount - 1].format('DD/MM/YYYY')}
        </Text>
      </Group>

      {/* Timeline Grid */}
      <Box ref={containerRef} style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <Box style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
          
          {/* Main Content Scrollable Area */}
          <Box style={{ flex: 1, position: 'relative', overflowY: 'auto', overflowX: 'hidden' }}>
            {/* Grid Header - Sticky */}
            <Box style={{ 
              display: 'flex', 
              borderBottom: '1px solid var(--mantine-color-default-border)',
              backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-7)' : 'var(--mantine-color-gray-0)',
              zIndex: 20,
              position: 'sticky',
              top: 0
            }}>
              {/* Left Column Header (Project Label) */}
              <Box style={{ 
                width: LEFT_COL_WIDTH, 
                borderRight: '1px solid var(--mantine-color-default-border)', 
                display: 'flex', 
                alignItems: 'center', 
                paddingLeft: 8,
                flexShrink: 0
              }}>
                <Text size="xs" fw={700}>PROJETO</Text>
              </Box>

              {/* Right Column (Days) */}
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
              {/* Vertical Grid Lines - offset by left column */}
              <Box style={{ 
                position: 'absolute', 
                top: 0, 
                left: LEFT_COL_WIDTH, 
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
                    opacity: 0.5
                  }} />
                ))}
              </Box>

              {/* Rows */}
              <Box style={{ minHeight: '100%', position: 'relative', zIndex: 10 }}>
                {Array.from({ length: displayRows }).map((_, rowIdx) => {
                  const position = taskPositions[rowIdx];
                  const linkedProj = position ? projectMap[position.task.projectId] : null;
                  const isCompleted = position ? position.task.progress === 100 : false;

                  return (
                    <Box 
                      key={rowIdx} 
                      style={{ 
                        height: ROW_HEIGHT, 
                        display: 'flex',
                        borderBottom: '1px solid var(--mantine-color-default-border)',
                        backgroundColor: rowIdx % 2 === 0 
                          ? 'transparent' 
                          : (colorScheme === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)')
                      }}
                    >
                      {/* Left Column (Project Label) */}
                      <Box style={{ 
                        width: LEFT_COL_WIDTH, 
                        borderRight: '1px solid var(--mantine-color-default-border)', 
                        display: 'flex', 
                        alignItems: 'center', 
                        padding: '0 8px',
                        overflow: 'hidden',
                        flexShrink: 0,
                        backgroundColor: colorScheme === 'dark' ? 'rgba(0,0,0,0.1)' : 'rgba(0,0,0,0.01)'
                      }}>
                        {position ? (
                          <Tooltip label={linkedProj?.name || 'Sem Projeto'} position="right" withArrow>
                            <Text size="xs" fw={600} truncate style={{ width: '100%' }}>
                              {linkedProj?.name || 'Sem Projeto'}
                            </Text>
                          </Tooltip>
                        ) : null}
                      </Box>

                      {/* Right Column (Timeline Bar Container) */}
                      <Box style={{ flex: 1, position: 'relative' }}>
                        {position && (
                          <Tooltip 
                            multiline 
                            w={300} 
                            withArrow 
                            label={
                              <Stack gap={4} p={4}>
                                <Group gap={6} align="center" wrap="nowrap">
                                  <Text fw={700} size="sm" style={{ flex: 1 }}>{position.task.title}</Text>
                                  {position.task.isFlowTask && (
                                    <Badge size="xs" color="grape" variant="filled" radius={0} style={{ flexShrink: 0 }}>
                                      Fluxo
                                    </Badge>
                                  )}
                                </Group>
                                <Text size="xs" c="dimmed">
                                  {formatDateTimeSP(position.task.startDate, 'DD/MM/YYYY')} - {formatDateTimeSP(position.task.endDate, 'DD/MM/YYYY')}
                                </Text>
                                <Text size="xs" fw={600} c={isCompleted ? "green" : "blue"}>
                                  Status: {isCompleted ? "Concluída" : `Em progresso (${position.task.progress}%)`}
                                </Text>
                                {linkedProj && (
                                  <Text size="xs">
                                    Projeto: <strong>{linkedProj.name}</strong>
                                  </Text>
                                )}
                                {position.task.description && (
                                  <Text size="xs" lineClamp={3} style={{ fontStyle: 'italic' }}>
                                    {position.task.description}
                                  </Text>
                                )}
                                {position.task.tags && position.task.tags.length > 0 && (
                                  <Group gap={4} mt={4}>
                                    {position.task.tags.map(tagName => {
                                      const tag = availableTags.find(t => t.name === tagName);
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
                                          {tagName}
                                        </Badge>
                                      );
                                    })}
                                  </Group>
                                )}
                                <Text size="10px" c="dimmed" mt={4} ta="center">
                                  Clique na barra para marcar/desmarcar como concluída
                                </Text>
                              </Stack>
                            }
                          >
                            <Box
                              onClick={() => onTaskClick?.(position.task)}
                              style={{
                                position: 'absolute',
                                top: 8,
                                bottom: 8,
                                left: position.left,
                                width: position.width,
                                backgroundColor: position.isPlaceholder 
                                  ? (colorScheme === 'dark' ? `var(--mantine-color-${position.statusColor}-9)` : `var(--mantine-color-${position.statusColor}-0)`) 
                                  : (colorScheme === 'dark' ? `var(--mantine-color-${position.statusColor}-8)` : `var(--mantine-color-${position.statusColor}-6)`),
                                borderTop: position.isPlaceholder 
                                  ? `1px dashed var(--mantine-color-${position.statusColor}-5)`
                                  : 'none',
                                borderBottom: position.isPlaceholder 
                                  ? `1px dashed var(--mantine-color-${position.statusColor}-5)`
                                  : 'none',
                                borderLeft: position.isPlaceholder
                                  ? `1px dashed var(--mantine-color-${position.statusColor}-5)`
                                  : (!position.isClampedStart ? '2px solid rgba(255,255,255,0.3)' : 'none'),
                                borderRight: position.isPlaceholder
                                  ? `1px dashed var(--mantine-color-${position.statusColor}-5)`
                                  : (!position.isClampedEnd ? '2px solid rgba(255,255,255,0.3)' : 'none'),
                                borderRadius: '0px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: position.isPlaceholder ? 'center' : 'flex-start',
                                padding: '0 8px',
                                overflow: 'hidden',
                                boxShadow: position.isPlaceholder ? 'none' : '0 2px 4px rgba(0,0,0,0.1)',
                                transition: 'transform 0.1s ease, filter 0.1s ease',
                                zIndex: 5,
                              }}
                              className="task-block"
                            >
                              <Group gap={4} wrap="nowrap" style={{ width: '100%', pointerEvents: 'none' }}>
                                {!position.isPlaceholder && isCompleted && (
                                  <IconClipboardCheck size={14} color="white" style={{ flexShrink: 0 }} />
                                )}
                                {!position.isPlaceholder && position.task.isFlowTask && !isCompleted && (
                                  <IconGitBranch size={14} color="rgba(255,255,255,0.9)" style={{ flexShrink: 0 }} />
                                )}
                                <Text 
                                  size="xs" 
                                  fw={700} 
                                  c={position.isPlaceholder ? `var(--mantine-color-${position.statusColor}-7)` : 'white'} 
                                  truncate 
                                  style={{ flex: 1, fontSize: position.isPlaceholder ? '12px' : undefined }}
                                >
                                  {position.isPlaceholder 
                                    ? (position.direction === 'left' ? '←' : '→') 
                                    : position.task.title
                                  }
                                </Text>
                              </Group>
                            </Box>
                          </Tooltip>
                        )}
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>

      <style dangerouslySetInnerHTML={{ __html: `
        .task-block:hover {
          filter: brightness(1.1);
          transform: translateY(-1px);
        }
        .task-block:active {
          transform: translateY(0);
        }
      `}} />
    </Box>
  );
}
