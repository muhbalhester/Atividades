import { useMemo, useRef, useState, useEffect } from 'react';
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
  Badge,
  Paper
} from '@mantine/core';
import { 
  IconChevronLeft, 
  IconChevronRight, 
  IconCalendarEvent,
  IconPlus, 
  IconMinus
} from '@tabler/icons-react';
import { FlowTask } from '../types';

interface FlowTimelineProps {
  tasks: FlowTask[];
  onTaskClick?: (task: FlowTask) => void;
  flowId: string;
}

const ROW_HEIGHT = 48;

export default function FlowTimeline({ tasks, onTaskClick, flowId }: FlowTimelineProps) {
  const { colorScheme } = useMantineColorScheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerHeight, setContainerHeight] = useState(0);

  const [columnCount, setColumnCount] = useState(11);
  const [startDayWindow, setStartDayWindow] = useState(1);

  // Track container height to calculate space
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

  // Grid columns viewport array
  const visibleDays = useMemo(() => {
    const daysArr = [];
    const end = startDayWindow + columnCount - 1;
    for (let i = startDayWindow; i <= end; i++) {
      daysArr.push(i);
    }
    return daysArr;
  }, [startDayWindow, columnCount]);

  // Viewport navigation & zoom handlers
  const handlePrev = () => setStartDayWindow(prev => Math.max(1, prev - 1));
  const handleNext = () => setStartDayWindow(prev => prev + 1);
  const handleResetD1 = () => setStartDayWindow(1);
  
  const handleZoomIn = () => setColumnCount(prev => Math.max(3, prev - 2));
  const handleZoomOut = () => setColumnCount(prev => Math.min(31, prev + 2));

  // Compute positions
  const taskPositions = useMemo(() => {
    const winStart = startDayWindow;
    const winEnd = startDayWindow + columnCount - 1;

    return tasks.map(task => {
      const start = task.startDay;
      const end = task.endDay;
      const statusColor = 'blue';

      // Case 1: Task is entirely before the window
      if (end < winStart) {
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
      if (start > winEnd) {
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
      const visibleStart = Math.max(start, winStart);
      const visibleEnd = Math.min(end, winEnd);

      const left = ((visibleStart - winStart) / columnCount) * 100;
      const width = ((visibleEnd - visibleStart + 1) / columnCount) * 100;

      return {
        task,
        left: `${left}%`,
        width: `${width}%`,
        isClampedStart: start < winStart,
        isClampedEnd: end > winEnd,
        isPlaceholder: false,
        statusColor
      };
    });
  }, [tasks, startDayWindow, columnCount]);

  const headerHeight = 45;
  const availableHeight = containerHeight - headerHeight;
  const maxRowsWithoutScroll = Math.floor(availableHeight / ROW_HEIGHT);
  const displayRows = Math.max(taskPositions.length, Math.max(0, maxRowsWithoutScroll));

  return (
    <Box style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Controls Bar - Matching CustomTimeline style exactly */}
      <Group justify="space-between" p="xs" style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
        <Group gap="xs">
          <Group gap={4}>
            <ActionIcon variant="subtle" onClick={handlePrev} title="Voltar 1 dia">
              <IconChevronLeft size={18} />
            </ActionIcon>
            <Button variant="light" size="compact-xs" onClick={handleResetD1} leftSection={<IconCalendarEvent size={14} />}>
              D1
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

          <Badge size="md" variant="light" color="blue" radius={0}>
            {tasks.length} {tasks.length === 1 ? 'Etapa' : 'Etapas'}
          </Badge>
        </Group>
        
        <Text size="sm" fw={600}>
          Dia {startDayWindow} - Dia {startDayWindow + columnCount - 1}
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
              <Box style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${columnCount}, 1fr)` }}>
                {visibleDays.map((dayNum, idx) => {
                  return (
                    <Box key={idx} style={{ 
                      padding: '8px 2px', 
                      textAlign: 'center',
                      borderRight: idx < columnCount - 1 ? '1px solid var(--mantine-color-default-border)' : 'none',
                      minWidth: 0,
                      overflow: 'hidden'
                    }}>
                      <Text size="xs" fw={700} truncate>
                        D{dayNum}
                      </Text>
                      <Text size="xs" c="dimmed" truncate>
                        Dia {dayNum}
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
                left: 0, 
                right: 0, 
                bottom: 0, 
                display: 'grid', 
                gridTemplateColumns: `repeat(${columnCount}, 1fr)`,
                pointerEvents: 'none',
                zIndex: 1
              }}>
                {visibleDays.map((_, idx) => (
                  <Box key={idx} style={{ 
                    borderRight: idx < columnCount - 1 ? '1px solid var(--mantine-color-default-border)' : 'none',
                    opacity: 0.5
                  }} />
                ))}
              </Box>

              {/* Rows */}
              <Box style={{ minHeight: '100%', position: 'relative', zIndex: 10 }}>
                {taskPositions.length === 0 ? (
                  <Paper p="xl" m="md" style={{ textAlign: 'center', background: 'transparent' }} withBorder radius={0}>
                    <Text size="sm" c="dimmed">Esse fluxo de trabalho padronizado não possui tarefas cadastradas.</Text>
                    <Text size="xs" c="dimmed" mt={4}>Cadastre tarefas clicando no botão para estruturar o fluxo de processos sequenciais.</Text>
                  </Paper>
                ) : (
                  Array.from({ length: displayRows }).map((_, rowIdx) => {
                    const position = taskPositions[rowIdx];
                    if (!position) {
                      return (
                        <Box 
                          key={`empty-${rowIdx}`} 
                          style={{ 
                            height: ROW_HEIGHT, 
                            borderBottom: '1px solid var(--mantine-color-default-border)',
                            backgroundColor: rowIdx % 2 === 0 
                              ? 'transparent' 
                              : (colorScheme === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)')
                          }} 
                        />
                      );
                    }

                    return (
                      <Box 
                        key={position.task.id} 
                        style={{ 
                          height: ROW_HEIGHT, 
                          position: 'relative',
                          borderBottom: '1px solid var(--mantine-color-default-border)',
                          backgroundColor: rowIdx % 2 === 0 
                            ? 'transparent' 
                            : (colorScheme === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)')
                        }}
                      >
                        <Tooltip 
                          multiline 
                          w={300} 
                          withArrow 
                          label={
                            <Stack gap={4} p={4}>
                              <Text fw={700} size="sm">{position.task.title}</Text>
                              <Text size="xs" c="cyan" fw={600}>
                                Dia {position.task.startDay} ao Dia {position.task.endDay}
                              </Text>
                              {position.task.description && (
                                <Text size="xs" lineClamp={3} style={{ fontStyle: 'italic' }}>
                                  {position.task.description}
                                </Text>
                              )}
                            </Stack>
                          }
                          radius={0}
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
                              justifyContent: position.isPlaceholder ? 'center' : 'space-between',
                              padding: '0 8px',
                              overflow: 'hidden',
                              boxShadow: position.isPlaceholder ? 'none' : '0 2px 4px rgba(0,0,0,0.1)',
                              transition: 'transform 0.1s ease, filter 0.1s ease',
                              zIndex: 5,
                            }}
                            className="task-block"
                          >
                            <Text 
                              size="xs" 
                              fw={700} 
                              c={position.isPlaceholder ? `var(--mantine-color-${position.statusColor}-7)` : 'white'} 
                              truncate 
                              style={{ pointerEvents: 'none', lineHeight: 1, fontSize: position.isPlaceholder ? '12px' : undefined }}
                            >
                              {position.isPlaceholder 
                                ? (position.direction === 'left' ? '←' : '→') 
                                : position.task.title
                              }
                            </Text>
                          </Box>
                        </Tooltip>
                      </Box>
                    );
                  })
                )}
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
