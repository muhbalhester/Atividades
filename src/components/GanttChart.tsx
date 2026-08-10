import { useState, useMemo, useEffect } from 'react';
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
  ScrollArea,
  Badge,
  Stack,
  Anchor,
  Switch
} from '@mantine/core';
import { 
  IconChevronLeft, 
  IconChevronRight, 
  IconCalendarEvent,
  IconPlus,
  IconMinus,
  IconFolder,
  IconTags,
  IconUser,
  IconSettings,
  IconEye,
  IconEyeOff,
  IconGitBranch
} from '@tabler/icons-react';
import { dayjs, getNowSP, formatDateTimeSP, getContrastColor } from '../utils';
import { Project, Task, Tag } from '../types';

export interface GanttChartProps {
  tasks: Task[];
  projects?: Project[];
  tags?: Tag[];
  onTaskClick?: (task: Task) => void;
  onProjectClick?: (projectId: string) => void;

  // Options configuration
  initialMode?: 'continuous' | 'categorized';
  initialGroupBy?: 'project' | 'tag';
  initialCenterDate?: Date | dayjs.Dayjs;
  initialDaysToShow?: number;
  initialShowCompleted?: boolean;
  initialShowOnlyFlowTasks?: boolean;

  // Mode locking control
  allowModeSwitch?: boolean;
  allowFlowFilter?: boolean;

  // Controlled properties
  mode?: 'continuous' | 'categorized';
  onModeChange?: (mode: 'continuous' | 'categorized') => void;
  groupBy?: 'project' | 'tag';
  onGroupByChange?: (groupBy: 'project' | 'tag') => void;
  centerDate?: dayjs.Dayjs;
  onCenterDateChange?: (date: dayjs.Dayjs) => void;
  daysToShow?: number;
  onDaysToShowChange?: (days: number) => void;
  showCompleted?: boolean;
  onShowCompletedChange?: (show: boolean) => void;
  showOnlyFlowTasks?: boolean;
  onShowOnlyFlowTasksChange?: (show: boolean) => void;

  height?: string | number;
  hideControls?: boolean;
}

const BASE_ROW_HEIGHT = 60;

export default function GanttChart({
  tasks,
  projects = [],
  tags = [],
  onTaskClick,
  onProjectClick,
  initialMode = 'categorized',
  initialGroupBy = 'project',
  initialCenterDate,
  initialDaysToShow = 15,
  initialShowCompleted = true,
  initialShowOnlyFlowTasks = false,
  allowModeSwitch = true,
  allowFlowFilter = true,
  mode,
  onModeChange,
  groupBy,
  onGroupByChange,
  centerDate,
  onCenterDateChange,
  daysToShow,
  onDaysToShowChange,
  showCompleted,
  onShowCompletedChange,
  showOnlyFlowTasks,
  onShowOnlyFlowTasksChange,
  height = '100%',
  hideControls = false
}: GanttChartProps) {
  const { colorScheme } = useMantineColorScheme();

  // Internal fallback states for uncontrolled usage
  const [internalMode, setInternalMode] = useState<'continuous' | 'categorized'>(initialMode);
  const [internalGroupBy, setInternalGroupBy] = useState<'project' | 'tag'>(initialGroupBy);
  const [internalCenterDate, setInternalCenterDate] = useState<dayjs.Dayjs>(() => 
    initialCenterDate ? dayjs(initialCenterDate) : dayjs().startOf('day')
  );

  useEffect(() => {
    if (initialCenterDate) {
      setInternalCenterDate(dayjs(initialCenterDate).startOf('day'));
    }
  }, [initialCenterDate]);
  const [internalDaysToShow, setInternalDaysToShow] = useState<number>(initialDaysToShow);
  const [internalShowCompleted, setInternalShowCompleted] = useState<boolean>(initialShowCompleted);
  const [internalShowOnlyFlowTasks, setInternalShowOnlyFlowTasks] = useState<boolean>(initialShowOnlyFlowTasks);

  // Resolved active options
  const activeMode = mode !== undefined ? mode : internalMode;
  const activeGroupBy = groupBy !== undefined ? groupBy : internalGroupBy;
  const activeCenterDate = centerDate !== undefined ? centerDate : internalCenterDate;
  const activeDaysToShow = daysToShow !== undefined ? daysToShow : internalDaysToShow;
  const activeShowCompleted = showCompleted !== undefined ? showCompleted : internalShowCompleted;
  const activeShowOnlyFlowTasks = showOnlyFlowTasks !== undefined ? showOnlyFlowTasks : internalShowOnlyFlowTasks;

  // State setters helpers
  const handleModeChange = (newMode: 'continuous' | 'categorized') => {
    if (onModeChange) onModeChange(newMode);
    else setInternalMode(newMode);
  };

  const handleGroupByChange = (newGroup: 'project' | 'tag') => {
    if (onGroupByChange) onGroupByChange(newGroup);
    else setInternalGroupBy(newGroup);
  };

  const handleCenterDateChange = (newDate: dayjs.Dayjs) => {
    if (onCenterDateChange) onCenterDateChange(newDate);
    else setInternalCenterDate(newDate);
  };

  const handleDaysToShowChange = (newDays: number) => {
    if (onDaysToShowChange) onDaysToShowChange(newDays);
    else setInternalDaysToShow(newDays);
  };

  const handleShowCompletedChange = (newShow: boolean) => {
    if (onShowCompletedChange) onShowCompletedChange(newShow);
    else setInternalShowCompleted(newShow);
  };

  const handleShowOnlyFlowTasksChange = (newShow: boolean) => {
    if (onShowOnlyFlowTasksChange) onShowOnlyFlowTasksChange(newShow);
    else setInternalShowOnlyFlowTasks(newShow);
  };

  // Navigation handlers
  const handlePrev = () => handleCenterDateChange(activeCenterDate.subtract(1, 'day'));
  const handleNext = () => handleCenterDateChange(activeCenterDate.add(1, 'day'));
  const handleToday = () => handleCenterDateChange(dayjs().startOf('day'));

  const handleZoomIn = () => handleDaysToShowChange(Math.max(5, activeDaysToShow - 2));
  const handleZoomOut = () => handleDaysToShowChange(Math.min(60, activeDaysToShow + 5));

  const handleJumpToTask = (task: Task) => {
    if (task && task.startDate) {
      handleCenterDateChange(dayjs(task.startDate.toDate()).startOf('day'));
    }
  };

  // Date range calculation
  const { days, windowStart, windowEnd } = useMemo(() => {
    const half = Math.floor(activeDaysToShow / 2);
    const start = activeCenterDate.subtract(half, 'days').startOf('day');
    const end = start.add(activeDaysToShow - 1, 'days').endOf('day');
    const daysArr = [];
    for (let i = 0; i < activeDaysToShow; i++) {
      daysArr.push(start.add(i, 'days'));
    }
    return {
      days: daysArr,
      windowStart: start.valueOf(),
      windowEnd: end.valueOf()
    };
  }, [activeCenterDate, activeDaysToShow]);

  const windowDuration = windowEnd - windowStart;

  // Project map lookup for quick project name resolution
  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    projects.forEach(p => map.set(p.id, p));
    return map;
  }, [projects]);

  // Tag resolver helper
  const resolveTag = (tagIdentifier: string): Tag | undefined => {
    return tags.find(t => t.id === tagIdentifier || t.name === tagIdentifier);
  };

  // Process rows and lanes according to mode & category
  const rows = useMemo(() => {
    // 1. Filter completed if showCompleted is false
    let filteredTasks = tasks;
    if (!activeShowCompleted) {
      filteredTasks = filteredTasks.filter(t => t.progress < 100);
    }

    // 2. Filter only workflow tasks if activeShowOnlyFlowTasks is true
    if (activeShowOnlyFlowTasks) {
      filteredTasks = filteredTasks.filter(t => Boolean(t.isFlowTask) || Boolean(t.flowId) || Boolean(t.flowTaskId));
    }

    // 3. Filter out tasks belonging to archived projects if project exists
    if (projects.length > 0) {
      const activeProjectIds = new Set(projects.filter(p => p.archived !== true).map(p => p.id));
      filteredTasks = filteredTasks.filter(t => !t.projectId || activeProjectIds.has(t.projectId));
    }

    // MODE: Continuous ('corrido') -> Single row layout
    if (activeMode === 'continuous') {
      const earlierTasks = filteredTasks.filter(task => {
        const end = dayjs(task.endDate.toDate()).endOf('day').valueOf();
        return end < windowStart;
      }).sort((a, b) => a.startDate.toDate().getTime() - b.startDate.toDate().getTime());

      const laterTasks = filteredTasks.filter(task => {
        const start = dayjs(task.startDate.toDate()).startOf('day').valueOf();
        return start > windowEnd;
      }).sort((a, b) => a.startDate.toDate().getTime() - b.startDate.toDate().getTime());

      // Filter tasks to visible window
      const visibleTasks = filteredTasks.filter(task => {
        const start = dayjs(task.startDate.toDate()).startOf('day').valueOf();
        const end = dayjs(task.endDate.toDate()).endOf('day').valueOf();
        return !(end < windowStart || start > windowEnd);
      });

      const sortedTasks = [...visibleTasks].sort(
        (a, b) => a.startDate.toDate().getTime() - b.startDate.toDate().getTime()
      );

      // In continuous mode, each task gets its own lane for clear individual layout
      const lanes: Task[][] = sortedTasks.map(t => [t]);

      return [{
        id: 'continuous-row',
        name: '',
        lanes,
        numLanes: Math.max(1, lanes.length),
        earlierTasks,
        laterTasks
      }];
    }

    // MODE: Categorized ('categorizado')
    const groups: { [key: string]: { name: string; tasks: Task[] } } = {};

    if (activeGroupBy === 'project') {
      const activeProjects = projects.filter(p => p.archived !== true);
      activeProjects.forEach(p => {
        const pTasks = filteredTasks.filter(t => t.projectId === p.id);
        if (pTasks.length > 0) {
          groups[p.id] = { name: p.name, tasks: pTasks };
        }
      });
      // Handle orphan tasks without project or project not in active list
      const assignedProjectIds = new Set(activeProjects.map(p => p.id));
      const orphanTasks = filteredTasks.filter(t => !t.projectId || !assignedProjectIds.has(t.projectId));
      if (orphanTasks.length > 0) {
        groups['no-project'] = { name: 'Sem Projeto', tasks: orphanTasks };
      }
    } else {
      // Group by Tag
      filteredTasks.forEach(t => {
        const tTags = t.tags || [];
        if (tTags.length === 0 || tTags.every(tag => !tag || tag.trim() === '')) {
          if (!groups['no-tag']) {
            groups['no-tag'] = { name: 'Sem Etiquetas', tasks: [] };
          }
          groups['no-tag'].tasks.push(t);
        } else {
          tTags.forEach(tagIdent => {
            if (!tagIdent || tagIdent.trim() === '') return;
            const tagObj = resolveTag(tagIdent);
            const resolvedName = tagObj ? tagObj.name : tagIdent;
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

    // Filter out categories that have no activities
    const validGroupEntries = Object.entries(groups).filter(([_, group]) => group.tasks.length > 0);

    return validGroupEntries.map(([id, group]) => {
      const earlierTasks = group.tasks.filter(task => {
        const end = dayjs(task.endDate.toDate()).endOf('day').valueOf();
        return end < windowStart;
      }).sort((a, b) => a.startDate.toDate().getTime() - b.startDate.toDate().getTime());

      const laterTasks = group.tasks.filter(task => {
        const start = dayjs(task.startDate.toDate()).startOf('day').valueOf();
        return start > windowEnd;
      }).sort((a, b) => a.startDate.toDate().getTime() - b.startDate.toDate().getTime());

      // Filter tasks to visible window
      const visibleTasks = group.tasks.filter(task => {
        const start = dayjs(task.startDate.toDate()).startOf('day').valueOf();
        const end = dayjs(task.endDate.toDate()).endOf('day').valueOf();
        return !(end < windowStart || start > windowEnd);
      });

      const sortedTasks = [...visibleTasks].sort(
        (a, b) => a.startDate.toDate().getTime() - b.startDate.toDate().getTime()
      );

      // Pack non-overlapping tasks into minimum lanes inside category
      const lanes: Task[][] = [];
      sortedTasks.forEach(task => {
        let placed = false;
        const taskStart = dayjs(task.startDate.toDate()).startOf('day').valueOf();
        for (let i = 0; i < lanes.length; i++) {
          const lastTaskInLane = lanes[i][lanes[i].length - 1];
          const lastEnd = dayjs(lastTaskInLane.endDate.toDate()).endOf('day').valueOf();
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
        numLanes: Math.max(1, lanes.length),
        earlierTasks,
        laterTasks
      };
    });
  }, [
    tasks, 
    projects, 
    tags, 
    activeMode, 
    activeGroupBy, 
    activeShowCompleted, 
    activeShowOnlyFlowTasks,
    windowStart, 
    windowEnd
  ]);

  const showLabelColumn = activeMode === 'categorized';
  const labelWidth = showLabelColumn ? 180 : 0;

  return (
    <Box style={{ display: 'flex', flexDirection: 'column', height, minHeight: 0, overflow: 'hidden' }}>
      {/* Controls Header */}
      {!hideControls && (
        <Paper p="sm" shadow="xs" withBorder radius={0} mb="xs">
          <Group justify="space-between" align="center" wrap="wrap" gap="xs">
            {/* Left Controls: Mode & Group By */}
            <Group gap="xs">
              {allowModeSwitch && (
                <SegmentedControl
                  size="xs"
                  value={activeMode}
                  onChange={(val: any) => handleModeChange(val)}
                  data={[
                    { label: 'Categorizado', value: 'categorized' },
                    { label: 'Corrido', value: 'continuous' }
                  ]}
                  radius={0}
                />
              )}

              {activeMode === 'categorized' && (
                <SegmentedControl
                  size="xs"
                  value={activeGroupBy}
                  onChange={(val: any) => handleGroupByChange(val)}
                  data={[
                    { label: 'Por Processo', value: 'project' },
                    { label: 'Por Etiqueta', value: 'tag' }
                  ]}
                  radius={0}
                />
              )}

              <Divider orientation="vertical" />

              <Switch
                size="xs"
                label={activeShowCompleted ? 'Concluídas: Sim' : 'Concluídas: Não'}
                checked={activeShowCompleted}
                onChange={(e) => handleShowCompletedChange(e.currentTarget.checked)}
                thumbIcon={
                  activeShowCompleted ? (
                    <IconEye size={12} color="var(--mantine-color-blue-6)" />
                  ) : (
                    <IconEyeOff size={12} color="var(--mantine-color-gray-6)" />
                  )
                }
              />

              {allowFlowFilter && (
                <>
                  <Divider orientation="vertical" />
                  <Switch
                    size="xs"
                    label={activeShowOnlyFlowTasks ? 'Somente Fluxos: Sim' : 'Somente Fluxos: Não'}
                    checked={activeShowOnlyFlowTasks}
                    onChange={(e) => handleShowOnlyFlowTasksChange(e.currentTarget.checked)}
                    thumbIcon={
                      <IconGitBranch size={12} color={activeShowOnlyFlowTasks ? 'var(--mantine-color-grape-6)' : 'var(--mantine-color-gray-6)'} />
                    }
                  />
                </>
              )}
            </Group>

            {/* Right Controls: Center Date & Zoom */}
            <Group gap="xs">
              <Group gap={4}>
                <ActionIcon variant="subtle" size="sm" onClick={handlePrev} title="Dia anterior">
                  <IconChevronLeft size={16} />
                </ActionIcon>
                <Button 
                  variant="light" 
                  size="compact-xs" 
                  onClick={handleToday} 
                  leftSection={<IconCalendarEvent size={12} />}
                >
                  Hoje
                </Button>
                <ActionIcon variant="subtle" size="sm" onClick={handleNext} title="Próximo dia">
                  <IconChevronRight size={16} />
                </ActionIcon>
              </Group>

              <Divider orientation="vertical" />

              <Group gap={4}>
                <ActionIcon variant="subtle" size="sm" onClick={handleZoomOut} title="Aumentar intervalo de dias">
                  <IconMinus size={16} />
                </ActionIcon>
                <Text size="xs" fw={600} w={35} ta="center">{activeDaysToShow}d</Text>
                <ActionIcon variant="subtle" size="sm" onClick={handleZoomIn} title="Diminuir intervalo de dias">
                  <IconPlus size={16} />
                </ActionIcon>
              </Group>

              <Text size="xs" fw={700} c="dimmed" ml="xs">
                {days[0]?.format('DD/MM')} - {days[days.length - 1]?.format('DD/MM/YYYY')}
              </Text>
            </Group>
          </Group>
        </Paper>
      )}

      {/* Main Diagram Area */}
      <Paper style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }} withBorder radius={0}>
        <ScrollArea style={{ flex: 1, minHeight: 0 }} type="auto" offsetScrollbars>
          <Box style={{ position: 'relative', width: '100%' }}>
            
            {/* Header row with date columns */}
            <Box style={{ 
              display: 'flex', 
              borderBottom: '1px solid var(--mantine-color-default-border)', 
              zIndex: 20, 
              position: 'sticky', 
              top: 0,
              backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-7)' : 'white'
            }}>
              {showLabelColumn && (
                <Box style={{ 
                  width: labelWidth, 
                  flexShrink: 0, 
                  borderRight: '1px solid var(--mantine-color-default-border)', 
                  backgroundColor: colorScheme === 'dark' ? 'var(--mantine-color-dark-8)' : 'var(--mantine-color-gray-0)', 
                  padding: '8px 12px',
                  position: 'sticky',
                  left: 0,
                  zIndex: 25
                }}>
                  <Text size="xs" fw={700} tt="uppercase" c="dimmed">
                    {activeGroupBy === 'project' ? 'Processo / Projeto' : 'Etiqueta'}
                  </Text>
                </Box>
              )}

              {/* Date columns */}
              <Box style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${activeDaysToShow}, 1fr)` }}>
                {days.map((day, idx) => {
                  const isToday = day.isSame(dayjs(), 'day');
                  return (
                    <Box key={idx} style={{ 
                      padding: '8px 2px', 
                      textAlign: 'center',
                      borderRight: idx < activeDaysToShow - 1 ? '1px solid var(--mantine-color-default-border)' : 'none',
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
                left: labelWidth, 
                right: 0, 
                bottom: 0, 
                display: 'grid', 
                gridTemplateColumns: `repeat(${activeDaysToShow}, 1fr)`,
                pointerEvents: 'none',
                zIndex: 1
              }}>
                {days.map((_, idx) => (
                  <Box key={idx} style={{ 
                    borderRight: idx < activeDaysToShow - 1 ? '1px solid var(--mantine-color-default-border)' : 'none',
                    opacity: 0.3
                  }} />
                ))}
              </Box>

              {/* Empty state when no categories or tasks found */}
              {rows.length === 0 && (
                <Box p="xl" ta="center">
                  <Text size="sm" c="dimmed" fs="italic">
                    Nenhuma categoria com atividades encontrada para o filtro selecionado.
                  </Text>
                </Box>
              )}

              {/* Rows */}
              {rows.map((row) => {
                const laneHeight = BASE_ROW_HEIGHT / 2;
                const rowHeight = Math.max(BASE_ROW_HEIGHT, row.numLanes * laneHeight);
                
                return (
                  <Box key={row.id} style={{ display: 'flex', borderBottom: '1px solid var(--mantine-color-default-border)', minHeight: rowHeight, position: 'relative', zIndex: 2 }}>
                    
                    {/* Row Label (only in categorized mode) */}
                    {showLabelColumn && (
                      <Box style={{ 
                        width: labelWidth, 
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
                            {activeGroupBy === 'project' ? <IconFolder size={16} color="gray" /> : <IconTags size={16} color="gray" />}
                          </Box>
                          {activeGroupBy === 'project' && row.id !== 'no-project' ? (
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
                    )}

                    {/* Row Content (Tasks & Side Indicators) */}
                    <Box style={{ flex: 1, position: 'relative', height: rowHeight, overflow: 'hidden' }}>
                      
                      {/* Left Side Indicator (Tasks prior to window) */}
                      {row.earlierTasks.length > 0 && (
                        <Box style={{ 
                          position: 'absolute', 
                          left: 6, 
                          top: 6, 
                          zIndex: 15,
                          pointerEvents: 'auto'
                        }}>
                          <Tooltip label={`${row.earlierTasks.length} atividade(s) antes do período visível. Clique para ver a mais recente.`}>
                            <Badge 
                              variant="filled" 
                              color="violet" 
                              size="xs" 
                              radius="xl"
                              leftSection={<IconChevronLeft size={10} />}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleJumpToTask(row.earlierTasks[row.earlierTasks.length - 1]);
                              }}
                              style={{ cursor: 'pointer', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}
                            >
                              {row.earlierTasks.length} {row.earlierTasks.length === 1 ? 'anterior' : 'anteriores'}
                            </Badge>
                          </Tooltip>
                        </Box>
                      )}

                      {/* Right Side Indicator (Tasks after window) */}
                      {row.laterTasks.length > 0 && (
                        <Box style={{ 
                          position: 'absolute', 
                          right: 6, 
                          top: 6, 
                          zIndex: 15,
                          pointerEvents: 'auto'
                        }}>
                          <Tooltip label={`${row.laterTasks.length} atividade(s) após o período visível. Clique para ver a mais próxima.`}>
                            <Badge 
                              variant="filled" 
                              color="violet" 
                              size="xs" 
                              radius="xl"
                              rightSection={<IconChevronRight size={10} />}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleJumpToTask(row.laterTasks[0]);
                              }}
                              style={{ cursor: 'pointer', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}
                            >
                              {row.laterTasks.length} {row.laterTasks.length === 1 ? 'futura' : 'futuras'}
                            </Badge>
                          </Tooltip>
                        </Box>
                      )}

                      {/* Message when category has tasks, but none fall into the current visible window */}
                      {row.lanes.length === 0 && (row.earlierTasks.length > 0 || row.laterTasks.length > 0) && (
                        <Box style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                          <Text size="xs" c="dimmed" fs="italic">
                            Atividades fora do intervalo exibido (consulte os indicadores nas laterais)
                          </Text>
                        </Box>
                      )}

                      {row.lanes.map((lane, laneIdx) => {
                        return lane.map(task => {
                          const start = dayjs(task.startDate.toDate()).startOf('day').toDate().getTime();
                          const end = dayjs(task.endDate.toDate()).endOf('day').toDate().getTime();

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

                          // Project Name Resolution for Popover
                          const proj = projectMap.get(task.projectId);
                          const projectName = proj ? proj.name : 'Sem Projeto';

                          const isWorkflowTask = Boolean(task.isFlowTask) || Boolean(task.flowId) || Boolean(task.flowTaskId);

                          return (
                            <Tooltip 
                              key={task.id} 
                              multiline 
                              w={320} 
                              withArrow 
                              withinPortal
                              label={
                                <Stack gap={6} p={4}>
                                  <Group justify="space-between" align="flex-start">
                                    <Text fw={700} size="sm">{task.title}</Text>
                                    {isWorkflowTask && (
                                      <Badge size="xs" color="grape" variant="filled" radius={0} leftSection={<IconGitBranch size={10} />}>
                                        Fluxo
                                      </Badge>
                                    )}
                                  </Group>
                                  
                                  <Group gap="xs" align="center">
                                    <Text size="xs" fw={600} c="blue">
                                      {projectName}
                                    </Text>
                                    <Text size="xs" c="dimmed">•</Text>
                                    <Text size="xs" c="dimmed">
                                      {formatDateTimeSP(task.startDate, 'DD/MM/YYYY')} - {formatDateTimeSP(task.endDate, 'DD/MM/YYYY')}
                                    </Text>
                                  </Group>

                                  {task.description && (
                                    <Text size="xs" lineClamp={4} style={{ fontStyle: 'italic', opacity: 0.9 }}>
                                      {task.description}
                                    </Text>
                                  )}

                                  {task.tags && task.tags.length > 0 && (
                                    <Group gap={4} mt={2}>
                                      {task.tags.map(tagIdent => {
                                        const tagObj = resolveTag(tagIdent);
                                        const tagDisplay = tagObj ? tagObj.name : tagIdent;
                                        return (
                                          <Badge 
                                            key={tagIdent} 
                                            size="xs" 
                                            variant="filled" 
                                            color={tagObj?.color || 'blue'}
                                            radius={0}
                                            leftSection={
                                              tagObj?.type === 'user' ? <IconUser size={10} /> : 
                                              tagObj?.type === 'process' ? <IconSettings size={10} /> : 
                                              null
                                            }
                                            styles={{
                                              label: { color: getContrastColor(tagObj?.color || '#228be6') }
                                            }}
                                          >
                                            {tagDisplay}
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
                                  zIndex: 2,
                                  transition: 'transform 0.1s ease, filter 0.1s ease',
                                }}
                                className="gantt-task-block"
                              >
                                <Group gap={4} wrap="nowrap" style={{ width: '100%', overflow: 'hidden' }}>
                                  {isWorkflowTask && <IconGitBranch size={11} color="white" style={{ flexShrink: 0 }} />}
                                  <Text size="10px" fw={700} c="white" truncate style={{ flex: 1 }}>
                                    {task.title}
                                  </Text>
                                </Group>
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

      <style dangerouslySetInnerHTML={{ __html: `
        .mantine-ScrollArea-scrollbar {
          z-index: 100 !important;
        }
        .gantt-task-block:hover {
          filter: brightness(1.1);
          transform: translateY(-1px);
          z-index: 8 !important;
        }
      `}} />
    </Box>
  );
}
