import React, { useState, useMemo, useEffect } from 'react';
import { 
  Paper, 
  Text, 
  Group, 
  Stack, 
  Badge, 
  Box, 
  ScrollArea, 
  TextInput, 
  Select, 
  Switch, 
  Tooltip, 
  ActionIcon, 
  Progress, 
  Divider, 
  Button, 
  Card,
  Center,
  Popover,
  Checkbox,
  useMantineColorScheme
} from '@mantine/core';
import { 
  IconGitBranch, 
  IconSearch, 
  IconUser, 
  IconUserOff,
  IconCalendar, 
  IconCheck, 
  IconAlertTriangle, 
  IconClock, 
  IconFilter, 
  IconFolder, 
  IconRefresh, 
  IconArrowUpRight,
  IconAdjustments,
  IconEye,
  IconEyeOff,
  IconUsers
} from '@tabler/icons-react';
import { Project, Task, Tag, Flow } from '../types';
import { dayjs, getNowSP } from '../utils';

interface FlowManagementViewProps {
  projects: Project[];
  tasks: Task[];
  tags: Tag[];
  flows?: Flow[];
  onTaskClick?: (task: Task) => void;
  onProjectClick?: (projectId: string) => void;
}

interface MatrixColumn {
  key: string;
  type: 'user' | 'unassigned';
  name: string;
  color: string;
  tag?: Tag;
}

const STORAGE_KEY_VISIBLE_USERS = 'flow_mgmt_visible_users';

export default function FlowManagementView({
  projects,
  tasks,
  tags,
  flows = [],
  onTaskClick,
  onProjectClick
}: FlowManagementViewProps) {
  const { colorScheme } = useMantineColorScheme();
  const isDark = colorScheme === 'dark';

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFlowId, setSelectedFlowId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed' | 'delayed'>('all');
  const [hideCompleted, setHideCompleted] = useState(false);
  const [hideEmptyProjects, setHideEmptyProjects] = useState(true);
  const [selectedUserFilter, setSelectedUserFilter] = useState<string>('all'); // 'all' | 'unassigned' | userTagId

  // User visibility popover & search state
  const [userFilterOpened, setUserFilterOpened] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');

  // Lookup Maps
  const flowMap = useMemo(() => {
    const map = new Map<string, Flow>();
    flows.forEach(f => map.set(f.id, f));
    return map;
  }, [flows]);

  const userTags = useMemo(() => {
    return tags.filter(t => t.type === 'user');
  }, [tags]);

  // All keys that can be selected: 'unassigned' + all user tag IDs
  const allSelectableKeys = useMemo(() => {
    return ['unassigned', ...userTags.map(u => u.id)];
  }, [userTags]);

  // Persistent Visible User IDs (stored in localStorage)
  // null indicates "all selectable keys are active by default"
  const [customVisibleIds, setCustomVisibleIds] = useState<string[] | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_VISIBLE_USERS);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Error loading visible users from localStorage', e);
    }
    return null;
  });

  // Save changes to localStorage whenever customVisibleIds changes
  const updateVisibleIds = (newIds: string[] | null) => {
    setCustomVisibleIds(newIds);
    try {
      if (newIds === null) {
        localStorage.removeItem(STORAGE_KEY_VISIBLE_USERS);
      } else {
        localStorage.setItem(STORAGE_KEY_VISIBLE_USERS, JSON.stringify(newIds));
      }
    } catch (e) {
      console.error('Error saving visible users to localStorage', e);
    }
  };

  // Effective list of visible user IDs (including 'unassigned')
  const effectiveVisibleIds = useMemo<string[]>(() => {
    if (customVisibleIds === null) {
      return allSelectableKeys;
    }
    return customVisibleIds;
  }, [customVisibleIds, allSelectableKeys]);

  // All tasks linked to workflows
  const allFlowTasks = useMemo(() => {
    return tasks.filter(t => Boolean(t.isFlowTask) || Boolean(t.flowId) || Boolean(t.flowTaskId));
  }, [tasks]);

  const now = useMemo(() => getNowSP(), []);

  // Helper to check if task is delayed
  const isTaskDelayed = (task: Task) => {
    if (task.progress >= 100) return false;
    if (!task.endDate) return false;
    const end = task.endDate.toDate ? task.endDate.toDate() : dayjs(task.endDate as any).toDate();
    return end < now;
  };

  // Helper to match task to a user tag
  const isTaskAssignedToUser = (task: Task, userTag: Tag) => {
    if (!task.tags || !Array.isArray(task.tags)) return false;
    return task.tags.includes(userTag.name) || task.tags.includes(userTag.id);
  };

  // Helper to check if task has NO user tag assigned
  const isTaskUnassigned = (task: Task) => {
    if (!task.tags || !Array.isArray(task.tags) || task.tags.length === 0) return true;
    return !userTags.some(u => isTaskAssignedToUser(task, u));
  };

  // Filtered flow tasks based on global controls
  const filteredFlowTasks = useMemo(() => {
    return allFlowTasks.filter(t => {
      // Flow filter
      if (selectedFlowId !== 'all' && t.flowId !== selectedFlowId) {
        return false;
      }

      // Hide completed toggle
      if (hideCompleted && t.progress >= 100) {
        return false;
      }

      // Status filter
      if (statusFilter === 'completed' && t.progress < 100) return false;
      if (statusFilter === 'pending' && t.progress >= 100) return false;
      if (statusFilter === 'delayed' && !isTaskDelayed(t)) return false;

      // User / Unassigned filter (from right panel or single zoom)
      if (selectedUserFilter === 'unassigned') {
        if (!isTaskUnassigned(t)) return false;
      } else if (selectedUserFilter !== 'all') {
        const targetTag = userTags.find(u => u.id === selectedUserFilter);
        if (targetTag && !isTaskAssignedToUser(t, targetTag)) {
          return false;
        }
      }

      // Search term
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const titleMatch = t.title?.toLowerCase().includes(term);
        const descMatch = t.description?.toLowerCase().includes(term);
        if (!titleMatch && !descMatch) return false;
      }

      return true;
    });
  }, [allFlowTasks, selectedFlowId, hideCompleted, statusFilter, selectedUserFilter, searchTerm, userTags, now]);

  // Compute metrics per user tag
  const userStats = useMemo(() => {
    return userTags.map(userTag => {
      const userTasks = allFlowTasks.filter(t => isTaskAssignedToUser(t, userTag));
      const completed = userTasks.filter(t => t.progress >= 100).length;
      const delayed = userTasks.filter(t => isTaskDelayed(t)).length;
      const pending = userTasks.filter(t => t.progress < 100 && !isTaskDelayed(t)).length;
      const total = userTasks.length;
      const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
      const isVisible = effectiveVisibleIds.includes(userTag.id);

      return {
        userTag,
        total,
        completed,
        pending,
        delayed,
        percent,
        isVisible
      };
    }).sort((a, b) => b.total - a.total);
  }, [userTags, allFlowTasks, effectiveVisibleIds, now]);

  // Stats for unassigned flow tasks (No user tag)
  const unassignedStats = useMemo(() => {
    const unassignedTasks = allFlowTasks.filter(t => isTaskUnassigned(t));
    const completed = unassignedTasks.filter(t => t.progress >= 100).length;
    const delayed = unassignedTasks.filter(t => isTaskDelayed(t)).length;
    const pending = unassignedTasks.filter(t => t.progress < 100 && !isTaskDelayed(t)).length;
    const total = unassignedTasks.length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    const isVisible = effectiveVisibleIds.includes('unassigned');

    return {
      total,
      completed,
      pending,
      delayed,
      percent,
      isVisible
    };
  }, [allFlowTasks, userTags, effectiveVisibleIds, now]);

  // Global KPIs for workflow tasks
  const globalStats = useMemo(() => {
    const total = allFlowTasks.length;
    const completed = allFlowTasks.filter(t => t.progress >= 100).length;
    const delayed = allFlowTasks.filter(t => isTaskDelayed(t)).length;
    const pending = total - completed;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, delayed, pending, percent };
  }, [allFlowTasks, now]);

  // Columns to display in matrix based on user visibility filter
  const matrixColumns = useMemo<MatrixColumn[]>(() => {
    const unassignedCol: MatrixColumn = {
      key: 'unassigned',
      type: 'unassigned',
      name: 'Não Atribuídas',
      color: '#f59f00' // amber / orange
    };

    // If a single user is clicked in the side panel
    if (selectedUserFilter === 'unassigned') {
      return [unassignedCol];
    }

    if (selectedUserFilter !== 'all') {
      const selected = userTags.filter(u => u.id === selectedUserFilter);
      return selected.map(u => ({
        key: u.id,
        type: 'user',
        name: u.name,
        color: u.color || '#228be6',
        tag: u
      }));
    }

    // Filter by effectiveVisibleIds
    const userCols: MatrixColumn[] = userTags
      .filter(u => effectiveVisibleIds.includes(u.id))
      .map(u => ({
        key: u.id,
        type: 'user',
        name: u.name,
        color: u.color || '#228be6',
        tag: u
      }));

    if (effectiveVisibleIds.includes('unassigned')) {
      return [...userCols, unassignedCol];
    }

    return userCols;
  }, [userTags, effectiveVisibleIds, selectedUserFilter]);

  // Active Projects list for rows
  const activeProjects = useMemo(() => {
    return projects
      .filter(p => p.archived !== true)
      .filter(p => {
        // If hideEmptyProjects is true, ensure project has workflow tasks in the currently visible columns
        if (hideEmptyProjects) {
          const hasVisibleTasks = filteredFlowTasks.some(t => {
            if (t.projectId !== p.id) return false;
            // Check if task belongs to any currently visible column
            if (isTaskUnassigned(t)) {
              return effectiveVisibleIds.includes('unassigned') || selectedUserFilter === 'unassigned';
            }
            return userTags.some(u => effectiveVisibleIds.includes(u.id) && isTaskAssignedToUser(t, u));
          });
          if (!hasVisibleTasks) return false;
        }

        // Project search filtering
        if (searchTerm.trim()) {
          const term = searchTerm.toLowerCase();
          const nameMatch = p.name?.toLowerCase().includes(term);
          const descMatch = p.description?.toLowerCase().includes(term);
          const taskMatch = filteredFlowTasks.some(t => t.projectId === p.id && t.title?.toLowerCase().includes(term));
          if (!nameMatch && !descMatch && !taskMatch) return false;
        }

        return true;
      })
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [projects, hideEmptyProjects, filteredFlowTasks, effectiveVisibleIds, selectedUserFilter, userTags, searchTerm]);

  // Toggle user visibility
  const handleToggleUser = (key: string) => {
    const isCurrentlyVisible = effectiveVisibleIds.includes(key);
    let next: string[];
    if (isCurrentlyVisible) {
      next = effectiveVisibleIds.filter(id => id !== key);
    } else {
      next = [...effectiveVisibleIds, key];
    }
    updateVisibleIds(next);
  };

  // Select all users
  const handleSelectAllUsers = () => {
    updateVisibleIds(null); // Reset to default (all)
  };

  // Deselect all users
  const handleDeselectAllUsers = () => {
    updateVisibleIds([]);
  };

  // Select only users with flow tasks
  const handleSelectUsersWithTasks = () => {
    const userIdsWithTasks = userTags
      .filter(u => allFlowTasks.some(t => isTaskAssignedToUser(t, u)))
      .map(u => u.id);
    
    const hasUnassignedTasks = allFlowTasks.some(t => isTaskUnassigned(t));
    if (hasUnassignedTasks) {
      userIdsWithTasks.push('unassigned');
    }
    updateVisibleIds(userIdsWithTasks);
  };

  // Reset all filters
  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedFlowId('all');
    setStatusFilter('all');
    setHideCompleted(false);
    setSelectedUserFilter('all');
  };

  // Filtered user list for popover search
  const filteredPopoverUsers = useMemo(() => {
    if (!userSearchQuery.trim()) return userTags;
    const q = userSearchQuery.toLowerCase();
    return userTags.filter(u => u.name.toLowerCase().includes(q));
  }, [userTags, userSearchQuery]);

  const isCustomUserFilterActive = customVisibleIds !== null && customVisibleIds.length !== allSelectableKeys.length;

  // Helper to render individual task block in cell
  const renderTaskBlock = (task: Task) => {
    const isCompleted = task.progress >= 100;
    const isDelayed = isTaskDelayed(task);
    const flowObj = task.flowId ? flowMap.get(task.flowId) : null;

    let blockBorder = isDark ? '#373a40' : '#dee2e6';
    let blockBg = isDark ? '#25262b' : '#ffffff';

    if (isCompleted) {
      blockBorder = '#40c057';
      blockBg = isDark ? '#143118' : '#ebfbee';
    } else if (isDelayed) {
      blockBorder = '#fa5252';
      blockBg = isDark ? '#381313' : '#fff5f5';
    }

    const startStr = task.startDate 
      ? dayjs(task.startDate.toDate ? task.startDate.toDate() : (task.startDate as any)).format('DD/MM') 
      : '';
    const endStr = task.endDate 
      ? dayjs(task.endDate.toDate ? task.endDate.toDate() : (task.endDate as any)).format('DD/MM') 
      : '';

    return (
      <Card 
        key={task.id}
        p="xs"
        radius={0}
        withBorder
        style={{ 
          borderColor: blockBorder,
          backgroundColor: blockBg,
          cursor: onTaskClick ? 'pointer' : 'default',
          transition: 'transform 0.15s ease, box-shadow 0.15s ease',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
        }}
        onClick={() => onTaskClick && onTaskClick(task)}
        className="hover:shadow-md hover:scale-[1.01]"
      >
        <Stack gap={4}>
          {/* Task Title & Status Tag */}
          <Group justify="space-between" align="flex-start" wrap="nowrap" gap={4}>
            <Text 
              size="xs" 
              fw={700} 
              lineClamp={2}
              style={{ 
                textDecoration: isCompleted ? 'line-through' : 'none',
                color: isCompleted ? (isDark ? '#909296' : '#868e96') : undefined
              }}
              title={task.title}
            >
              {task.title}
            </Text>
            
            {isCompleted ? (
              <Badge size="xs" color="green" variant="filled" radius={0} p={2}>
                <IconCheck size={10} />
              </Badge>
            ) : isDelayed ? (
              <Badge size="xs" color="red" variant="filled" radius={0}>
                Atraso
              </Badge>
            ) : (
              <Badge size="xs" color="grape" variant="light" radius={0}>
                {task.progress}%
              </Badge>
            )}
          </Group>

          {/* Flow Name & Dates */}
          <Group justify="space-between" align="center" gap={4}>
            {flowObj ? (
              <Text size="9px" fw={600} c="grape" truncate style={{ maxWidth: 100 }} title={flowObj.name}>
                {flowObj.name}
              </Text>
            ) : (
              <Group gap={2}>
                <IconGitBranch size={10} color="gray" />
                <Text size="9px" c="dimmed">Fluxo</Text>
              </Group>
            )}

            {(startStr || endStr) && (
              <Group gap={2} align="center">
                <IconCalendar size={10} color="gray" />
                <Text size="9px" c={isDelayed ? 'red' : 'dimmed'} fw={isDelayed ? 700 : 500}>
                  {startStr} - {endStr}
                </Text>
              </Group>
            )}
          </Group>

          {/* Mini Progress Bar */}
          {!isCompleted && (
            <Progress 
              value={task.progress || 0} 
              size={3} 
              color={isDelayed ? 'red' : 'grape'} 
              radius={0} 
            />
          )}
        </Stack>
      </Card>
    );
  };

  return (
    <Box style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Top Header & Filters Bar */}
      <Paper 
        p="sm" 
        withBorder 
        radius={0} 
        mb="xs" 
        style={{ 
          backgroundColor: isDark ? 'var(--mantine-color-dark-7)' : '#ffffff',
          flexShrink: 0 
        }}
      >
        <Stack gap="xs">
          {/* Row 1: Title and context badges */}
          <Group justify="space-between" align="center" wrap="wrap" gap="xs">
            <Group gap="xs">
              <Badge 
                size="lg" 
                color="grape" 
                variant="filled" 
                radius={0} 
                leftSection={<IconGitBranch size={16} />}
              >
                Gerenciamento de Fluxos
              </Badge>
              <Text size="xs" c="dimmed">
                Matriz de projetos vs. usuários para tarefas vinculadas a fluxos de trabalho
              </Text>
            </Group>

            <Group gap="xs">
              <Badge size="xs" color="grape" variant="light" radius={0}>
                {allFlowTasks.length} {allFlowTasks.length === 1 ? 'tarefa de fluxo' : 'tarefas de fluxo'}
              </Badge>
              <Badge size="xs" color="blue" variant="light" radius={0}>
                {projects.filter(p => !p.archived).length} projetos ativos
              </Badge>
            </Group>
          </Group>

          <Divider />

          {/* Row 2: Search and Filters Bar directly below title */}
          <Group justify="space-between" align="center" wrap="wrap" gap="xs">
            <Group gap="xs" wrap="wrap" style={{ flex: 1 }}>
              <TextInput
                placeholder="Buscar projeto ou tarefa..."
                size="xs"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.currentTarget.value)}
                leftSection={<IconSearch size={14} />}
                style={{ width: 200 }}
                radius={0}
                rightSection={searchTerm ? (
                  <ActionIcon size="xs" variant="subtle" color="gray" onClick={() => setSearchTerm('')}>
                    ×
                  </ActionIcon>
                ) : null}
              />

              {flows.length > 0 && (
                <Select
                  size="xs"
                  placeholder="Filtrar por Fluxo"
                  value={selectedFlowId}
                  onChange={(val) => setSelectedFlowId(val || 'all')}
                  data={[
                    { value: 'all', label: 'Todos os Fluxos' },
                    ...flows.map(f => ({ value: f.id, label: f.name }))
                  ]}
                  style={{ width: 170 }}
                  radius={0}
                />
              )}

              <Select
                size="xs"
                value={statusFilter}
                onChange={(val: any) => setStatusFilter(val || 'all')}
                data={[
                  { value: 'all', label: 'Todos os Status' },
                  { value: 'pending', label: 'Em Andamento' },
                  { value: 'completed', label: 'Concluídas' },
                  { value: 'delayed', label: 'Atrasadas' },
                ]}
                style={{ width: 140 }}
                radius={0}
              />

              {/* Persistent User Filter Popover */}
              <Popover 
                opened={userFilterOpened} 
                onChange={setUserFilterOpened} 
                position="bottom-start" 
                withArrow 
                shadow="md"
                withinPortal
              >
                <Popover.Target>
                  <Button 
                    size="xs" 
                    variant={isCustomUserFilterActive ? 'filled' : 'light'} 
                    color={isCustomUserFilterActive ? 'grape' : 'gray'}
                    radius={0}
                    onClick={() => setUserFilterOpened((o) => !o)}
                    leftSection={<IconUsers size={14} />}
                    rightSection={
                      <Badge 
                        size="xs" 
                        variant={isCustomUserFilterActive ? 'filled' : 'outline'} 
                        color={isCustomUserFilterActive ? 'white' : 'grape'}
                        c={isCustomUserFilterActive ? 'grape' : undefined}
                        radius={0}
                      >
                        {effectiveVisibleIds.length}/{allSelectableKeys.length}
                      </Badge>
                    }
                  >
                    Exibir Usuários
                  </Button>
                </Popover.Target>

                <Popover.Dropdown p="xs" style={{ width: 300, maxWidth: '95vw', zIndex: 1000 }}>
                  <Stack gap="xs">
                    <Group justify="space-between" align="center">
                      <Text size="xs" fw={700}>Usuários Visíveis</Text>
                      <Badge size="xs" variant="light" color="grape" radius={0}>
                        {effectiveVisibleIds.length} selecionados
                      </Badge>
                    </Group>

                    <Text size="10px" c="dimmed">
                      Personalize as colunas da matriz. A preferência é salva automaticamente.
                    </Text>

                    <TextInput
                      placeholder="Filtrar por nome..."
                      size="xs"
                      value={userSearchQuery}
                      onChange={(e) => setUserSearchQuery(e.currentTarget.value)}
                      leftSection={<IconSearch size={12} />}
                      radius={0}
                      rightSection={userSearchQuery ? (
                        <ActionIcon size="xs" variant="subtle" color="gray" onClick={() => setUserSearchQuery('')}>
                          ×
                        </ActionIcon>
                      ) : null}
                    />

                    {/* Preset quick action buttons */}
                    <Group gap={4} grow>
                      <Button size="compact-xs" variant="light" color="blue" onClick={handleSelectAllUsers} radius={0}>
                        Todos
                      </Button>
                      <Button size="compact-xs" variant="light" color="grape" onClick={handleSelectUsersWithTasks} radius={0}>
                        C/ Tarefas
                      </Button>
                      <Button size="compact-xs" variant="light" color="gray" onClick={handleDeselectAllUsers} radius={0}>
                        Nenhum
                      </Button>
                    </Group>

                    <Divider />

                    {/* Checkbox List with native overflow scrolling */}
                    <Box 
                      style={{ 
                        maxHeight: '280px', 
                        overflowY: 'auto', 
                        overflowX: 'hidden',
                        paddingRight: '6px',
                        overscrollBehavior: 'contain'
                      }}
                    >
                      <Stack gap={6}>
                        {/* Unassigned column checkbox */}
                        {(!userSearchQuery || 'não atribuídas'.includes(userSearchQuery.toLowerCase())) && (
                          <Paper 
                            p={4} 
                            withBorder 
                            radius={0} 
                            style={{ 
                              backgroundColor: isDark ? 'var(--mantine-color-dark-7)' : '#fff9db',
                              borderColor: isDark ? '#594514' : '#ffe066'
                            }}
                          >
                            <Group justify="space-between" align="center" wrap="nowrap">
                              <Checkbox
                                size="xs"
                                label={
                                  <Group gap={6} wrap="nowrap">
                                    <IconUserOff size={12} color="#f59f00" />
                                    <Text size="xs" fw={600} c={isDark ? '#ffd43b' : '#d97706'}>
                                      Não Atribuídas
                                    </Text>
                                  </Group>
                                }
                                checked={effectiveVisibleIds.includes('unassigned')}
                                onChange={() => handleToggleUser('unassigned')}
                              />
                              <Badge size="xs" color="orange" variant="light" radius={0}>
                                {unassignedStats.total}
                              </Badge>
                            </Group>
                          </Paper>
                        )}

                        {/* User tags checkboxes */}
                        {filteredPopoverUsers.map(u => {
                          const count = allFlowTasks.filter(t => isTaskAssignedToUser(t, u)).length;
                          const isChecked = effectiveVisibleIds.includes(u.id);

                          return (
                            <Group key={u.id} justify="space-between" align="center" wrap="nowrap" py={2}>
                              <Checkbox
                                size="xs"
                                label={
                                  <Group gap={6} wrap="nowrap">
                                    <Box 
                                      style={{ 
                                        width: 10, 
                                        height: 10, 
                                        backgroundColor: u.color || '#228be6',
                                        flexShrink: 0 
                                      }} 
                                    />
                                    <Text size="xs" truncate style={{ maxWidth: 160 }} title={u.name}>
                                      {u.name}
                                    </Text>
                                  </Group>
                                }
                                checked={isChecked}
                                onChange={() => handleToggleUser(u.id)}
                              />
                              <Badge size="xs" color={count > 0 ? 'grape' : 'gray'} variant={count > 0 ? 'light' : 'subtle'} radius={0}>
                                {count}
                              </Badge>
                            </Group>
                          );
                        })}

                        {filteredPopoverUsers.length === 0 && (
                          <Text size="xs" c="dimmed" ta="center" py="xs">
                            Nenhum usuário encontrado
                          </Text>
                        )}
                      </Stack>
                    </Box>
                  </Stack>
                </Popover.Dropdown>
              </Popover>

              <Switch
                size="xs"
                label="Ocultar concluídas"
                checked={hideCompleted}
                onChange={(e) => setHideCompleted(e.currentTarget.checked)}
              />

              <Switch
                size="xs"
                label="Ocultar sem tarefas"
                checked={hideEmptyProjects}
                onChange={(e) => setHideEmptyProjects(e.currentTarget.checked)}
              />
            </Group>

            {(searchTerm || selectedFlowId !== 'all' || statusFilter !== 'all' || hideCompleted || selectedUserFilter !== 'all' || isCustomUserFilterActive) && (
              <Button 
                variant="subtle" 
                color="gray" 
                size="xs" 
                onClick={() => {
                  handleResetFilters();
                  handleSelectAllUsers();
                }}
                leftSection={<IconRefresh size={12} />}
                radius={0}
              >
                Limpar
              </Button>
            )}
          </Group>
        </Stack>
      </Paper>

      {/* Main Content Area: 3/4 Table on Left, 1/4 Column on Right */}
      <Box style={{ flex: 1, minHeight: 0, display: 'flex', gap: 12, overflow: 'hidden' }}>
        
        {/* 3/4 LEFT: MATRIX TABLE */}
        <Paper 
          withBorder 
          radius={0} 
          style={{ 
            flex: 3, 
            minWidth: 0, 
            display: 'flex', 
            flexDirection: 'column', 
            overflow: 'hidden',
            backgroundColor: isDark ? 'var(--mantine-color-dark-8)' : '#ffffff' 
          }}
        >
          {/* Table Header Summary Bar */}
          <Box 
            p="xs" 
            style={{ 
              borderBottom: `1px solid ${isDark ? 'var(--mantine-color-dark-4)' : '#e9ecef'}`,
              backgroundColor: isDark ? 'var(--mantine-color-dark-7)' : '#f8f9fa' 
            }}
          >
            <Group justify="space-between" align="center">
              <Group gap="xs">
                <Text size="xs" fw={700} tt="uppercase" c="dimmed">
                  Matriz de Distribuição ({activeProjects.length} {activeProjects.length === 1 ? 'Projeto' : 'Projetos'} exibidos)
                </Text>
                {selectedUserFilter !== 'all' && (
                  <Badge size="xs" color="grape" variant="light" radius={0}>
                    {selectedUserFilter === 'unassigned' ? 'Filtro isolado: Não Atribuídas' : 'Filtro isolado de usuário'}
                  </Badge>
                )}
                {isCustomUserFilterActive && selectedUserFilter === 'all' && (
                  <Badge size="xs" color="blue" variant="outline" radius={0}>
                    {matrixColumns.length} de {allSelectableKeys.length} colunas visíveis
                  </Badge>
                )}
              </Group>

              <Text size="xs" c="dimmed">
                {filteredFlowTasks.length} {filteredFlowTasks.length === 1 ? 'tarefa de fluxo encontrada' : 'tarefas de fluxo encontradas'}
              </Text>
            </Group>
          </Box>

          {/* Matrix Scroll Container with scrollbar elevated above sticky columns */}
          <ScrollArea 
            style={{ flex: 1, height: '100%' }} 
            type="always" 
            offsetScrollbars
            styles={{
              scrollbar: {
                zIndex: 35, // Ensures horizontal scrollbar sits ABOVE sticky left project columns (z-index 2 and 10)
              },
              thumb: {
                zIndex: 36,
              },
              corner: {
                zIndex: 35,
              }
            }}
          >
            <Box pb="md" style={{ minWidth: Math.max(850, 260 + matrixColumns.length * 240) }}>
              <table 
                style={{ 
                  width: '100%', 
                  borderCollapse: 'collapse', 
                  fontSize: '12px',
                  tableLayout: 'fixed'
                }}
              >
                {/* Table Header Columns */}
                <thead>
                  <tr style={{ backgroundColor: isDark ? 'var(--mantine-color-dark-6)' : '#f1f3f5' }}>
                    {/* Project Column Header (Sticky Left & Top) */}
                    <th 
                      style={{ 
                        width: '260px', 
                        minWidth: '260px',
                        padding: '10px 12px', 
                        textAlign: 'left', 
                        position: 'sticky', 
                        left: 0, 
                        top: 0, 
                        zIndex: 10,
                        backgroundColor: isDark ? 'var(--mantine-color-dark-6)' : '#f1f3f5',
                        borderBottom: `2px solid ${isDark ? 'var(--mantine-color-dark-4)' : '#dee2e6'}`,
                        borderRight: `2px solid ${isDark ? 'var(--mantine-color-dark-4)' : '#dee2e6'}`
                      }}
                    >
                      <Group justify="space-between">
                        <Group gap={6}>
                          <IconFolder size={16} color="var(--mantine-color-blue-5)" />
                          <Text size="xs" fw={700} tt="uppercase">Projeto</Text>
                        </Group>
                        <Badge size="xs" variant="outline" color="gray" radius={0}>
                          {activeProjects.length}
                        </Badge>
                      </Group>
                    </th>

                    {/* Dynamic Columns: User Tags + Unassigned Tasks Column */}
                    {matrixColumns.map(col => {
                      // Total tasks for this column in the filtered dataset
                      const colTaskCount = col.type === 'unassigned'
                        ? filteredFlowTasks.filter(t => isTaskUnassigned(t)).length
                        : filteredFlowTasks.filter(t => col.tag && isTaskAssignedToUser(t, col.tag)).length;

                      const isUnassigned = col.type === 'unassigned';

                      return (
                        <th 
                          key={col.key}
                          style={{ 
                            width: '240px', 
                            minWidth: '240px',
                            padding: '8px 10px', 
                            textAlign: 'left',
                            position: 'sticky', 
                            top: 0, 
                            zIndex: 5,
                            backgroundColor: isUnassigned
                              ? (isDark ? '#2e2612' : '#fff9db')
                              : (isDark ? 'var(--mantine-color-dark-6)' : '#f1f3f5'),
                            borderBottom: `2px solid ${isDark ? 'var(--mantine-color-dark-4)' : '#dee2e6'}`,
                            borderRight: `1px solid ${isDark ? 'var(--mantine-color-dark-4)' : '#e9ecef'}`
                          }}
                        >
                          <Group justify="space-between" wrap="nowrap">
                            <Group gap={6} wrap="nowrap" style={{ overflow: 'hidden' }}>
                              {isUnassigned ? (
                                <IconUserOff size={14} color="#f59f00" style={{ flexShrink: 0 }} />
                              ) : (
                                <Box 
                                  style={{ 
                                    width: 10, 
                                    height: 10, 
                                    backgroundColor: col.color,
                                    flexShrink: 0 
                                  }} 
                                />
                              )}
                              <Text 
                                size="xs" 
                                fw={700} 
                                truncate 
                                title={col.name}
                                style={{ 
                                  color: isUnassigned 
                                    ? (isDark ? '#ffd43b' : '#d97706') 
                                    : (isDark ? '#ffffff' : '#212529') 
                                }}
                              >
                                {col.name}
                              </Text>
                            </Group>
                            <Badge 
                              size="xs" 
                              variant={colTaskCount > 0 ? 'filled' : 'subtle'} 
                              color={isUnassigned ? (colTaskCount > 0 ? 'orange' : 'gray') : (colTaskCount > 0 ? 'grape' : 'gray')}
                              radius={0}
                            >
                              {colTaskCount}
                            </Badge>
                          </Group>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                {/* Table Body Rows */}
                <tbody>
                  {matrixColumns.length === 0 ? (
                    <tr>
                      <td 
                        colSpan={2} 
                        style={{ padding: '40px', textAlign: 'center', color: 'gray' }}
                      >
                        <Stack align="center" gap="xs">
                          <IconEyeOff size={36} color="gray" style={{ opacity: 0.5 }} />
                          <Text fw={600} size="sm">Nenhum usuário selecionado para exibição.</Text>
                          <Text size="xs" c="dimmed">Clique em "Exibir Usuários" no topo para selecionar quais usuários deseja ver.</Text>
                          <Button size="xs" variant="light" color="grape" onClick={handleSelectAllUsers} radius={0}>
                            Exibir Todos os Usuários
                          </Button>
                        </Stack>
                      </td>
                    </tr>
                  ) : activeProjects.length === 0 ? (
                    <tr>
                      <td 
                        colSpan={matrixColumns.length + 1} 
                        style={{ padding: '40px', textAlign: 'center', color: 'gray' }}
                      >
                        <Stack align="center" gap="xs">
                          <IconGitBranch size={36} color="gray" style={{ opacity: 0.5 }} />
                          <Text fw={600} size="sm">Nenhum projeto ou tarefa de fluxo encontrada com os filtros atuais.</Text>
                          <Button size="xs" variant="light" color="blue" onClick={handleResetFilters} radius={0}>
                            Limpar Filtros
                          </Button>
                        </Stack>
                      </td>
                    </tr>
                  ) : (
                    activeProjects.map((project, index) => {
                      const isEven = index % 2 === 0;
                      const rowBg = isDark 
                        ? (isEven ? 'var(--mantine-color-dark-8)' : 'var(--mantine-color-dark-7)') 
                        : (isEven ? '#ffffff' : '#fafbfc');

                      // Flow tasks for this project
                      const projTasks = filteredFlowTasks.filter(t => t.projectId === project.id);

                      return (
                        <tr 
                          key={project.id} 
                          style={{ 
                            backgroundColor: rowBg,
                            borderBottom: `1px solid ${isDark ? 'var(--mantine-color-dark-5)' : '#e9ecef'}`
                          }}
                        >
                          {/* Row Header: Project Info (Sticky Left) */}
                          <td 
                            style={{ 
                              padding: '12px 10px', 
                              verticalAlign: 'top',
                              position: 'sticky', 
                              left: 0, 
                              zIndex: 2,
                              backgroundColor: isDark 
                                ? (isEven ? 'var(--mantine-color-dark-8)' : 'var(--mantine-color-dark-7)') 
                                : (isEven ? '#ffffff' : '#fafbfc'),
                              borderRight: `2px solid ${isDark ? 'var(--mantine-color-dark-4)' : '#dee2e6'}`
                            }}
                          >
                            <Stack gap={4}>
                              <Group justify="space-between" align="flex-start" wrap="nowrap">
                                <Text 
                                  fw={700} 
                                  size="xs" 
                                  style={{ 
                                    cursor: onProjectClick ? 'pointer' : 'default',
                                    wordBreak: 'break-word' 
                                  }}
                                  onClick={() => onProjectClick && onProjectClick(project.id)}
                                  className={onProjectClick ? 'hover:underline text-blue-600 dark:text-blue-400' : ''}
                                  title={project.name}
                                >
                                  {project.name}
                                </Text>

                                {onProjectClick && (
                                  <ActionIcon 
                                    size="xs" 
                                    variant="subtle" 
                                    color="blue" 
                                    onClick={() => onProjectClick(project.id)}
                                    title="Abrir Projeto"
                                  >
                                    <IconArrowUpRight size={12} />
                                  </ActionIcon>
                                )}
                              </Group>

                              <Group gap={4} wrap="wrap">
                                {project.priority && (
                                  <Badge 
                                    size="xs" 
                                    radius={0}
                                    variant="light"
                                    color={
                                      project.priority === 'alta' ? 'red' : 
                                      project.priority === 'média' ? 'yellow' : 'blue'
                                    }
                                  >
                                    {project.priority}
                                  </Badge>
                                )}

                                <Badge size="xs" radius={0} variant="outline" color="grape">
                                  {projTasks.length} {projTasks.length === 1 ? 'fluxo' : 'fluxos'}
                                </Badge>
                              </Group>
                            </Stack>
                          </td>

                          {/* Matrix Cells: For Each Column */}
                          {matrixColumns.map(col => {
                            const isUnassigned = col.type === 'unassigned';
                            const cellTasks = isUnassigned
                              ? projTasks.filter(t => isTaskUnassigned(t))
                              : projTasks.filter(t => col.tag && isTaskAssignedToUser(t, col.tag));

                            return (
                              <td 
                                key={col.key}
                                style={{ 
                                  padding: '8px 10px', 
                                  verticalAlign: 'top',
                                  backgroundColor: isUnassigned && cellTasks.length > 0 
                                    ? (isDark ? 'rgba(245, 159, 0, 0.05)' : 'rgba(255, 249, 219, 0.4)')
                                    : undefined,
                                  borderRight: `1px solid ${isDark ? 'var(--mantine-color-dark-5)' : '#e9ecef'}`
                                }}
                              >
                                {cellTasks.length === 0 ? (
                                  <Center style={{ height: '100%', minHeight: '36px', opacity: 0.3 }}>
                                    <Text size="xs" c="dimmed">-</Text>
                                  </Center>
                                ) : (
                                  <Stack gap={6}>
                                    {cellTasks.map(task => renderTaskBlock(task))}
                                  </Stack>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </Box>
          </ScrollArea>
        </Paper>

        {/* 1/4 RIGHT: CLASSIFICATION BY USER (QUANTIDADE DE TAREFAS POR USUÁRIO) */}
        <Paper 
          withBorder 
          radius={0} 
          style={{ 
            flex: 1, 
            minWidth: 260, 
            maxWidth: 360, 
            display: 'flex', 
            flexDirection: 'column', 
            overflow: 'hidden',
            backgroundColor: isDark ? 'var(--mantine-color-dark-8)' : '#ffffff' 
          }}
        >
          {/* Header Panel */}
          <Box 
            p="sm" 
            style={{ 
              borderBottom: `1px solid ${isDark ? 'var(--mantine-color-dark-4)' : '#e9ecef'}`,
              backgroundColor: isDark ? 'var(--mantine-color-dark-7)' : '#f8f9fa' 
            }}
          >
            <Group justify="space-between" align="center" mb={4}>
              <Group gap={6}>
                <IconUser size={16} color="var(--mantine-color-grape-5)" />
                <Text fw={700} size="sm">Tarefas por Usuário</Text>
              </Group>
              <Badge size="sm" color="grape" variant="filled" radius={0}>
                {globalStats.total} total
              </Badge>
            </Group>
            <Group justify="space-between" align="center">
              <Text size="xs" c="dimmed">
                Contabilização e ranking de fluxos
              </Text>
              {isCustomUserFilterActive && (
                <Badge size="xs" variant="dot" color="grape" radius={0}>
                  {effectiveVisibleIds.length}/{allSelectableKeys.length} visíveis
                </Badge>
              )}
            </Group>
          </Box>

          {/* KPI Summary Block */}
          <Box p="xs" style={{ borderBottom: `1px solid ${isDark ? 'var(--mantine-color-dark-5)' : '#e9ecef'}` }}>
            <Group grow gap="xs">
              <Paper p="xs" withBorder radius={0} style={{ textAlign: 'center', backgroundColor: isDark ? 'var(--mantine-color-dark-7)' : '#f8f9fa' }}>
                <Text size="10px" tt="uppercase" fw={700} c="dimmed">Concluídas</Text>
                <Text size="lg" fw={800} c="green">{globalStats.completed}</Text>
                <Text size="9px" c="dimmed">{globalStats.percent}% do total</Text>
              </Paper>

              <Paper p="xs" withBorder radius={0} style={{ textAlign: 'center', backgroundColor: isDark ? 'var(--mantine-color-dark-7)' : '#f8f9fa' }}>
                <Text size="10px" tt="uppercase" fw={700} c="dimmed">Em Aberto</Text>
                <Text size="lg" fw={800} c="blue">{globalStats.pending}</Text>
                <Text size="9px" c={globalStats.delayed > 0 ? 'red' : 'dimmed'} fw={globalStats.delayed > 0 ? 700 : 500}>
                  {globalStats.delayed} atrasadas
                </Text>
              </Paper>
            </Group>
          </Box>

          {/* User List Classified by Flow Tasks */}
          <ScrollArea style={{ flex: 1 }} p="xs" offsetScrollbars>
            <Stack gap="xs">
              {userStats.length === 0 ? (
                <Text size="xs" c="dimmed" ta="center" py="xl">
                  Nenhuma etiqueta do tipo usuário cadastrada.
                </Text>
              ) : (
                userStats.map(({ userTag, total, completed, pending, delayed, percent, isVisible }) => {
                  const isSelected = selectedUserFilter === userTag.id;

                  return (
                    <Card 
                      key={userTag.id}
                      p="xs"
                      withBorder
                      radius={0}
                      style={{ 
                        borderColor: isSelected 
                          ? 'var(--mantine-color-grape-6)' 
                          : (isDark ? 'var(--mantine-color-dark-4)' : '#dee2e6'),
                        backgroundColor: isSelected 
                          ? (isDark ? 'var(--mantine-color-dark-6)' : '#f3f0ff') 
                          : (isDark ? 'var(--mantine-color-dark-7)' : '#ffffff'),
                        opacity: isVisible ? 1 : 0.55,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                      onClick={() => {
                        // Toggle user filter in main matrix
                        setSelectedUserFilter(prev => prev === userTag.id ? 'all' : userTag.id);
                      }}
                      className="hover:border-grape-500"
                    >
                      <Stack gap={6}>
                        {/* User Tag & Task Count */}
                        <Group justify="space-between" align="center" wrap="nowrap">
                          <Group gap={6} wrap="nowrap" style={{ overflow: 'hidden' }}>
                            <Box 
                              style={{ 
                                width: 12, 
                                height: 12, 
                                backgroundColor: userTag.color || '#228be6',
                                flexShrink: 0 
                              }} 
                            />
                            <Text fw={700} size="xs" truncate title={userTag.name}>
                              {userTag.name}
                            </Text>
                            {!isVisible && (
                              <Tooltip label="Coluna oculta na matriz" withArrow>
                                <Badge size="xs" color="gray" variant="outline" radius={0}>
                                  oculto
                                </Badge>
                              </Tooltip>
                            )}
                          </Group>

                          <Group gap={4} wrap="nowrap">
                            <Badge 
                              size="md" 
                              color={total > 0 ? 'grape' : 'gray'} 
                              variant={total > 0 ? 'filled' : 'subtle'} 
                              radius={0}
                            >
                              {total} {total === 1 ? 'tarefa' : 'tarefas'}
                            </Badge>
                          </Group>
                        </Group>

                        {/* Breakdown Badges */}
                        <Group justify="space-between" align="center" gap={4}>
                          <Group gap={4}>
                            <Badge size="xs" color="green" variant="light" radius={0}>
                              {completed} ok
                            </Badge>
                            <Badge size="xs" color="blue" variant="light" radius={0}>
                              {pending} pend
                            </Badge>
                            {delayed > 0 && (
                              <Badge size="xs" color="red" variant="filled" radius={0}>
                                {delayed} atraso
                              </Badge>
                            )}
                          </Group>

                          <Text size="xs" fw={700} c={percent === 100 ? 'green' : 'dimmed'}>
                            {percent}%
                          </Text>
                        </Group>

                        {/* Progress bar */}
                        <Progress 
                          value={percent} 
                          color={percent === 100 ? 'green' : 'grape'} 
                          size={5} 
                          radius={0} 
                        />
                      </Stack>
                    </Card>
                  );
                })
              )}

              {/* Unassigned Tasks Card (interactive filter in side panel) */}
              {unassignedStats.total > 0 && (
                <Card 
                  p="xs" 
                  withBorder 
                  radius={0} 
                  style={{ 
                    borderColor: selectedUserFilter === 'unassigned'
                      ? '#f59f00'
                      : (isDark ? 'var(--mantine-color-dark-4)' : '#dee2e6'),
                    backgroundColor: selectedUserFilter === 'unassigned'
                      ? (isDark ? '#2e2612' : '#fff9db')
                      : (isDark ? 'var(--mantine-color-dark-7)' : '#f8f9fa'),
                    opacity: unassignedStats.isVisible ? 1 : 0.55,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                  onClick={() => {
                    setSelectedUserFilter(prev => prev === 'unassigned' ? 'all' : 'unassigned');
                  }}
                  className="hover:border-yellow-500"
                >
                  <Stack gap={6}>
                    <Group justify="space-between" align="center" wrap="nowrap">
                      <Group gap={6} wrap="nowrap">
                        <IconUserOff size={14} color="#f59f00" />
                        <Text size="xs" fw={700} c={isDark ? '#ffd43b' : '#d97706'}>
                          Não Atribuídas (Sem Tag)
                        </Text>
                        {!unassignedStats.isVisible && (
                          <Badge size="xs" color="gray" variant="outline" radius={0}>
                            oculto
                          </Badge>
                        )}
                      </Group>
                      <Badge size="md" color="orange" variant={selectedUserFilter === 'unassigned' ? 'filled' : 'light'} radius={0}>
                        {unassignedStats.total} {unassignedStats.total === 1 ? 'tarefa' : 'tarefas'}
                      </Badge>
                    </Group>

                    <Group justify="space-between" align="center" gap={4}>
                      <Group gap={4}>
                        <Badge size="xs" color="green" variant="light" radius={0}>
                          {unassignedStats.completed} ok
                        </Badge>
                        <Badge size="xs" color="blue" variant="light" radius={0}>
                          {unassignedStats.pending} pend
                        </Badge>
                        {unassignedStats.delayed > 0 && (
                          <Badge size="xs" color="red" variant="filled" radius={0}>
                            {unassignedStats.delayed} atraso
                          </Badge>
                        )}
                      </Group>

                      <Text size="xs" fw={700} c="dimmed">
                        {unassignedStats.percent}%
                      </Text>
                    </Group>

                    <Progress 
                      value={unassignedStats.percent} 
                      color="orange" 
                      size={5} 
                      radius={0} 
                    />
                  </Stack>
                </Card>
              )}
            </Stack>
          </ScrollArea>

          {/* Footer note */}
          <Box 
            p="xs" 
            style={{ 
              borderTop: `1px solid ${isDark ? 'var(--mantine-color-dark-4)' : '#e9ecef'}`,
              backgroundColor: isDark ? 'var(--mantine-color-dark-7)' : '#f8f9fa' 
            }}
          >
            <Text size="10px" c="dimmed" ta="center">
              Clique no card para isolar um usuário ou use "Exibir Usuários" no topo para personalizar as colunas.
            </Text>
          </Box>
        </Paper>

      </Box>
    </Box>
  );
}
