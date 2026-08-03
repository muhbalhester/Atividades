import React, { useState, useMemo } from 'react';
import { 
  Paper, 
  Grid, 
  Text, 
  Group, 
  Title, 
  Select, 
  Stack, 
  Badge, 
  RingProgress, 
  Progress,
  ThemeIcon,
  Tooltip,
  SegmentedControl,
  Box,
  Divider,
  SimpleGrid,
  Table,
  Button
} from '@mantine/core';
import { 
  IconTrendingUp, 
  IconClipboardList, 
  IconShoppingCart, 
  IconFolder, 
  IconClock, 
  IconAlertCircle,
  IconBuilding,
  IconCategory,
  IconGitBranch,
  IconCalendar,
  IconCheck,
  IconHourglassLow,
  IconListNumbers,
  IconTag
} from '@tabler/icons-react';
import { dayjs, formatDateTimeSP, getNowSP, getContrastColor } from '../utils';
import { Demand, Project, Task, Flow, Tag } from '../types';

interface DesempenhoViewProps {
  demands: Demand[];
  projects: Project[];
  tasks: Task[];
  flows?: Flow[];
  tags?: Tag[];
}

export default function DesempenhoView({ demands, projects, tasks, flows = [], tags = [] }: DesempenhoViewProps) {
  const [selectedYear, setSelectedYear] = useState<string>('Todos');
  const [periodType, setPeriodType] = useState<string>('month'); // 'month' | 'year'

  // Get list of unique years in dataset to populate the select filter
  const availableYears = useMemo(() => {
    const years = new Set<number>();
    
    // Add current year as dynamic fallback
    years.add(dayjs().year());
    
    demands.forEach(d => {
      if (d.registrationDate) {
        const y = dayjs(d.registrationDate.toDate()).year();
        if (y) years.add(y);
      }
    });

    projects.forEach(p => {
      if (p.createdAt) {
        const y = dayjs(p.createdAt.toDate()).year();
        if (y) years.add(y);
      }
    });

    return Array.from(years).sort((a, b) => b - a).map(String);
  }, [demands, projects]);

  // Filter datasets by selected year
  const filteredDemands = useMemo(() => {
    if (selectedYear === 'Todos') return demands;
    const yr = parseInt(selectedYear, 10);
    return demands.filter(d => d.registrationDate && dayjs(d.registrationDate.toDate()).year() === yr);
  }, [demands, selectedYear]);

  const filteredProjects = useMemo(() => {
    if (selectedYear === 'Todos') return projects;
    const yr = parseInt(selectedYear, 10);
    return projects.filter(p => p.createdAt && dayjs(p.createdAt.toDate()).year() === yr);
  }, [projects, selectedYear]);

  // General KPIs computations
  const stats = useMemo(() => {
    const totalDemands = filteredDemands.length;
    
    // Total purchases (compras) based on demand.purchases array size
    const totalPurchases = filteredDemands.reduce((sum, d) => sum + (d.purchases?.length || 0), 0);
    
    const totalProjects = filteredProjects.length;

    // Filter demands with registered and forwarding dates for computation
    const forwardedDemands = filteredDemands.filter(d => d.registrationDate && d.forwardDate);
    
    let avgForwardDays = 0;
    if (forwardedDemands.length > 0) {
      const sumDays = forwardedDemands.reduce((sum, d) => {
        const start = dayjs(d.registrationDate.toDate());
        const end = dayjs(d.forwardDate!.toDate());
        const diff = end.diff(start, 'day');
        return sum + Math.max(0, diff); // protect against minor data entry issues
      }, 0);
      avgForwardDays = Math.round((sumDays / forwardedDemands.length) * 10) / 10;
    }

    return {
      totalDemands,
      totalPurchases,
      totalProjects,
      avgForwardDays,
      forwardedCount: forwardedDemands.length
    };
  }, [filteredDemands, filteredProjects]);

  // Workflows Analytics and Durations calculation
  const flowAnalytics = useMemo(() => {
    // We want to calculate duration of flows for projects
    // Map of flowId -> list of flow instances inside projects
    const flowInstances: { 
      [flowId: string]: Array<{
        project: Project;
        durationDays: number;
        avgProgress: number;
        isCompleted: boolean;
        startDate: Date;
        endDate: Date;
      }> 
    } = {};

    // Filter tasks that belong to a flow
    const flowTasks = tasks.filter(t => t.isFlowTask && t.flowId);

    // Group flow tasks by project and flowId
    const grouped: { [key: string]: Task[] } = {};
    flowTasks.forEach(task => {
      if (task.projectId && task.flowId) {
        const key = `${task.projectId}_${task.flowId}`;
        if (!grouped[key]) {
          grouped[key] = [];
        }
        grouped[key].push(task);
      }
    });

    // Compute metrics for each class of project + flowId
    Object.entries(grouped).forEach(([key, taskList]) => {
      const [projId, flId] = key.split('_');
      const project = projects.find(p => p.id === projId);
      if (!project) return; // ignore orphaned tasks

      // Find earliest start date and latest end date
      let minStart = dayjs(taskList[0].startDate.toDate());
      let maxEnd = dayjs(taskList[0].endDate.toDate());
      let totalProgress = 0;
      let allCompleted = true;

      taskList.forEach(t => {
        const s = dayjs(t.startDate.toDate());
        const e = dayjs(t.endDate.toDate());
        if (s.isBefore(minStart)) minStart = s;
        if (e.isAfter(maxEnd)) maxEnd = e;
        
        totalProgress += t.progress || 0;
        if ((t.progress || 0) < 100) {
          allCompleted = false;
        }
      });

      const durationDays = Math.max(1, maxEnd.diff(minStart, 'day') + 1);
      const avgProgress = taskList.length > 0 ? Math.round(totalProgress / taskList.length) : 0;

      if (!flowInstances[flId]) {
        flowInstances[flId] = [];
      }

      flowInstances[flId].push({
        project,
        durationDays,
        avgProgress,
        isCompleted: allCompleted,
        startDate: minStart.toDate(),
        endDate: maxEnd.toDate()
      });
    });

    // Translate flowInstances using the flows array
    const flowsSummary = flows.map(f => {
      const instances = flowInstances[f.id] || [];
      const count = instances.length;
      
      const avgDuration = count > 0 
        ? Math.round(instances.reduce((sum, inst) => sum + inst.durationDays, 0) / count)
        : 0;

      const completedCount = instances.filter(i => i.isCompleted).length;

      // Find the min/max duration
      const durations = instances.map(i => i.durationDays);
      const maxDuration = durations.length > 0 ? Math.max(...durations) : 0;
      const minDuration = durations.length > 0 ? Math.min(...durations) : 0;

      // Global completion rate for tasks inside this flow
      const avgFlowProgress = count > 0
        ? Math.round(instances.reduce((sum, inst) => sum + inst.avgProgress, 0) / count)
        : 0;

      return {
        id: f.id,
        name: f.name,
        description: f.description,
        instances,
        count,
        avgDuration,
        completedCount,
        minDuration,
        maxDuration,
        avgFlowProgress
      };
    }).filter(f => f.count > 0); // only show flows that are applied to projects

    // Calculate aggregated workflow metrics
    const totalLinkedProjects = new Set(flowTasks.map(t => t.projectId)).size;
    const totalInsts = flowsSummary.reduce((sum, f) => sum + f.count, 0);
    const overallAvgDuration = totalInsts > 0 
      ? Math.round(flowsSummary.reduce((sum, f) => sum + (f.avgDuration * f.count), 0) / totalInsts)
      : 0;

    // Find shortest/longest flow averages
    let shortestFlow: { name: string; avg: number } | null = null;
    let longestFlow: { name: string; avg: number } | null = null;

    flowsSummary.forEach(f => {
      if (!shortestFlow || f.avgDuration < shortestFlow.avg) {
        shortestFlow = { name: f.name, avg: f.avgDuration };
      }
      if (!longestFlow || f.avgDuration > longestFlow.avg) {
        longestFlow = { name: f.name, avg: f.avgDuration };
      }
    });

    return {
      flowsSummary,
      totalLinkedProjects,
      totalInstances: totalInsts,
      overallAvgDuration,
      shortestFlow,
      longestFlow
    };
  }, [tasks, projects, flows]);

  // Main Period Chart Data: grouping counts by months of selectedYear (or all years if "Todos" is selected)
  const chartData = useMemo(() => {
    if (periodType === 'year') {
      // Group by year
      const yearsMap: { [key: string]: { label: string; demands: number; purchases: number; projects: number } } = {};
      
      // Determine unique years to construct the model
      const yearsList = new Set<string>();
      demands.forEach(d => {
        if (d.registrationDate) {
          yearsList.add(String(dayjs(d.registrationDate.toDate()).year()));
        }
      });
      projects.forEach(p => {
        if (p.createdAt) {
          yearsList.add(String(dayjs(p.createdAt.toDate()).year()));
        }
      });
      
      // Seed fallback years in case dataset is empty
      if (yearsList.size === 0) {
        yearsList.add(String(dayjs().year()));
      }

      const sortedYears = Array.from(yearsList).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
      
      sortedYears.forEach(yr => {
        yearsMap[yr] = { label: yr, demands: 0, purchases: 0, projects: 0 };
      });

      // Distribute demands
      demands.forEach(d => {
        if (d.registrationDate) {
          const yr = String(dayjs(d.registrationDate.toDate()).year());
          if (yearsMap[yr]) {
            yearsMap[yr].demands += 1;
            yearsMap[yr].purchases += (d.purchases?.length || 0);
          }
        }
      });

      // Distribute projects
      projects.forEach(p => {
        if (p.createdAt) {
          const yr = String(dayjs(p.createdAt.toDate()).year());
          if (yearsMap[yr]) {
            yearsMap[yr].projects += 1;
          }
        }
      });

      return Object.values(yearsMap);
    } else {
      // Group by month
      const monthsMap: { [key: number]: { label: string; demands: number; purchases: number; projects: number; monthKey: number } } = {};
      const ptMonthsList = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
      
      // Initialize 12 months
      for (let i = 0; i < 12; i++) {
        monthsMap[i] = { label: ptMonthsList[i], demands: 0, purchases: 0, projects: 0, monthKey: i };
      }

      // Fill in records
      filteredDemands.forEach(d => {
        if (d.registrationDate) {
          const monthIdx = dayjs(d.registrationDate.toDate()).month();
          monthsMap[monthIdx].demands += 1;
          monthsMap[monthIdx].purchases += (d.purchases?.length || 0);
        }
      });

      filteredProjects.forEach(p => {
        if (p.createdAt) {
          const monthIdx = dayjs(p.createdAt.toDate()).month();
          monthsMap[monthIdx].projects += 1;
        }
      });

      return Object.values(monthsMap).sort((a, b) => a.monthKey - b.monthKey);
    }
  }, [filteredDemands, filteredProjects, demands, projects, periodType]);

  // Max value calculation for chart scaling
  const chartMaxValue = useMemo(() => {
    let max = 5;
    chartData.forEach(item => {
      if (item.demands > max) max = item.demands;
      if (item.purchases > max) max = item.purchases;
      if (item.projects > max) max = item.projects;
    });
    // Add a safe buffer for top labeling space
    return Math.ceil(max * 1.15);
  }, [chartData]);


  // Distribution Breakdown mappings for visualizations
  
  // 1. Demand Status (Situação)
  const demandsByStatus = useMemo(() => {
    const statusCounts: { [key: string]: number } = {};
    filteredDemands.forEach(d => {
      const s = d.status || 'Sem Estado';
      statusCounts[s] = (statusCounts[s] || 0) + 1;
    });
    
    return Object.entries(statusCounts)
      .map(([name, count]) => ({
        name,
        count,
        percent: filteredDemands.length > 0 ? Math.round((count / filteredDemands.length) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count);
  }, [filteredDemands]);

  // 2. Project Priorities
  const projectsByPriority = useMemo(() => {
    let alta = 0;
    let media = 0;
    let baixa = 0;

    filteredProjects.forEach(p => {
      if (p.priority === 'alta') alta++;
      else if (p.priority === 'média') media++;
      else baixa++;
    });

    const total = filteredProjects.length;

    return {
      alta: { count: alta, percent: total > 0 ? Math.round((alta / total) * 100) : 0 },
      media: { count: media, percent: total > 0 ? Math.round((media / total) * 100) : 0 },
      baixa: { count: baixa, percent: total > 0 ? Math.round((baixa / total) * 100) : 0 }
    };
  }, [filteredProjects]);

  // 3. Top 5 Requesters (Demandantes)
  const topRequesters = useMemo(() => {
    const requestersMap: { [key: string]: number } = {};
    filteredDemands.forEach(d => {
      const r = d.requester || 'Não Declarado';
      requestersMap[r] = (requestersMap[r] || 0) + 1;
    });

    return Object.entries(requestersMap)
      .map(([name, count]) => ({
        name,
        count,
        percent: filteredDemands.length > 0 ? Math.round((count / filteredDemands.length) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [filteredDemands]);

  // 4. Top 5 Types of Demands
  const topTypes = useMemo(() => {
    const typesMap: { [key: string]: number } = {};
    filteredDemands.forEach(d => {
      const t = d.type || 'Inespecífico / Outro';
      typesMap[t] = (typesMap[t] || 0) + 1;
    });

    return Object.entries(typesMap)
      .map(([name, count]) => ({
        name,
        count,
        percent: filteredDemands.length > 0 ? Math.round((count / filteredDemands.length) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [filteredDemands]);

  // User tags performance analytics
  const userTagsAnalytics = useMemo(() => {
    const now = getNowSP();
    
    // Find non-archived projects to filter out archived tasks if needed (matching Dashboard.tsx logic)
    const nonArchivedProjectIds = new Set(
      projects.filter(p => p.archived !== true).map(p => p.id)
    );

    // Only user tags
    const uTags = tags.filter(t => t.type === 'user');

    const result = uTags.map(tag => {
      // Find tasks linked to this tag (by name or ID)
      const linkedTasks = tasks.filter(t => 
        t.tags && 
        (t.tags.includes(tag.name) || t.tags.includes(tag.id)) && 
        nonArchivedProjectIds.has(t.projectId)
      );

      const total = linkedTasks.length;
      const completed = linkedTasks.filter(t => t.progress === 100).length;
      const overdue = linkedTasks.filter(t => t.progress < 100 && t.endDate.toDate() < now).length;
      const pending = total - completed; // Total unfinished tasks
      const pendingOnTime = pending - overdue; // Pending but not overdue

      const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

      return {
        tag,
        total,
        completed,
        overdue,
        pending,
        pendingOnTime,
        completionRate
      };
    });

    // Calculate aggregated statistics for all user tags combined
    const totalTasksUserTags = result.reduce((sum, item) => sum + item.total, 0);
    const totalCompletedUserTags = result.reduce((sum, item) => sum + item.completed, 0);
    const totalOverdueUserTags = result.reduce((sum, item) => sum + item.overdue, 0);
    const totalPendingUserTags = result.reduce((sum, item) => sum + item.pending, 0);
    const overallCompletionRate = totalTasksUserTags > 0 ? Math.round((totalCompletedUserTags / totalTasksUserTags) * 100) : 0;

    // Sort by total tasks descending, or completion rate, or tag name. 
    // Let's sort by total tasks descending so active tags are prominent.
    const sortedTags = result.sort((a, b) => b.total - a.total || a.tag.name.localeCompare(b.tag.name));

    return {
      tagsData: sortedTags,
      totalTasksUserTags,
      totalCompletedUserTags,
      totalOverdueUserTags,
      totalPendingUserTags,
      overallCompletionRate
    };
  }, [tasks, projects, tags]);

  return (
    <Stack gap="md" style={{ overflowY: 'auto', height: '100%', paddingBottom: '50px' }} p="xs">
      <Group justify="space-between" align="center" wrap="nowrap" gap="sm">
        <div>
          <Title order={1} size="h2" mb={2}>📈 Desempenho & Estatísticas</Title>
          <Text size="sm" c="dimmed">Acompanhe a volumetria e progresso histórico de demandas, compras realizadas e projetos criados.</Text>
        </div>
        
        <Group gap="xs" style={{ flexShrink: 0 }}>
          <Select
            label="Ano de Análise"
            value={selectedYear}
            onChange={(val) => setSelectedYear(val || 'Todos')}
            data={['Todos', ...availableYears]}
            radius={0}
            w={120}
            size="sm"
          />
        </Group>
      </Group>

      {/* KPI Cards Grid */}
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md">
        <Paper p="md" withBorder radius={0} className="relative overflow-hidden">
          <Group justify="space-between" align="flex-start">
            <Stack gap={4}>
              <Text c="dimmed" size="xs" tt="uppercase" fw={700}>Demandas</Text>
              <Title order={3} size="h1" fw={900}>{stats.totalDemands}</Title>
              <Text size="xs" c="dimmed" mt={4}>Cadastradas no período selecionado</Text>
            </Stack>
            <ThemeIcon color="blue" variant="light" size="xl" radius={0}>
              <IconClipboardList size={22} />
            </ThemeIcon>
          </Group>
        </Paper>

        <Paper p="md" withBorder radius={0} className="relative overflow-hidden">
          <Group justify="space-between" align="flex-start">
            <Stack gap={4}>
              <Text c="dimmed" size="xs" tt="uppercase" fw={700}>Compras Vinculadas</Text>
              <Title order={3} size="h1" fw={900} c="orange">{stats.totalPurchases}</Title>
              <Text size="xs" c="dimmed" mt={4}>Itens nos fluxos de compras no período</Text>
            </Stack>
            <ThemeIcon color="orange" variant="light" size="xl" radius={0}>
              <IconShoppingCart size={22} />
            </ThemeIcon>
          </Group>
        </Paper>

        <Paper p="md" withBorder radius={0} className="relative overflow-hidden">
          <Group justify="space-between" align="flex-start">
            <Stack gap={4}>
              <Text c="dimmed" size="xs" tt="uppercase" fw={700}>Projetos Criados</Text>
              <Title order={3} size="h1" fw={900} c="grape">{stats.totalProjects}</Title>
              <Text size="xs" c="dimmed" mt={4}>Planos de ação e cronogramas iniciados</Text>
            </Stack>
            <ThemeIcon color="grape" variant="light" size="xl" radius={0}>
              <IconFolder size={22} />
            </ThemeIcon>
          </Group>
        </Paper>

        <Paper p="md" withBorder radius={0} className="relative overflow-hidden">
          <Group justify="space-between" align="flex-start">
            <Stack gap={4}>
              <Text c="dimmed" size="xs" tt="uppercase" fw={700}>Tempo de Encaminhamento</Text>
              {stats.avgForwardDays > 0 ? (
                <Title order={3} size="h1" fw={900} c="green">
                  {stats.avgForwardDays} <span style={{ fontSize: '14px', fontWeight: 500 }}>dias</span>
                </Title>
              ) : (
                <Title order={3} size="h1" fw={900} c="dimmed">-</Title>
              )}
              <Text size="xs" c="dimmed" mt={4}>Média para despacho ({stats.forwardedCount} encaminhados)</Text>
            </Stack>
            <ThemeIcon color="green" variant="light" size="xl" radius={0}>
              <IconClock size={22} />
            </ThemeIcon>
          </Group>
        </Paper>
      </SimpleGrid>

      {/* Main Period Flow Chart with Custom SVG Columns */}
      <Paper p="xl" withBorder radius={0}>
        <Group justify="space-between" align="center" mb="lg">
          <div>
            <Group gap="xs">
              <IconTrendingUp size={20} className="text-gray-600" />
              <Text fw={700} size="md">Quantidades Registradas por Período</Text>
            </Group>
            <Text size="xs" c="dimmed">Evolução comparativa ao longo do tempo (Diferenciado por Demanda, Compras e Projetos)</Text>
          </div>
          <SegmentedControl
            value={periodType}
            onChange={setPeriodType}
            data={[
              { label: 'Meses', value: 'month' },
              { label: 'Anos', value: 'year' },
            ]}
            size="xs"
            radius={0}
          />
        </Group>

        <Box style={{ position: 'relative', width: '100%' }}>
          {/* Legend indicator */}
          <Group gap="xl" justify="center" mb="lg" size="xs">
            <Group gap={6}>
              <Box style={{ width: 14, height: 14, backgroundColor: '#228be6' }} />
              <Text size="xs" fw={500}>Demandas</Text>
            </Group>
            <Group gap={6}>
              <Box style={{ width: 14, height: 14, backgroundColor: '#f76707' }} />
              <Text size="xs" fw={500}>Compras</Text>
            </Group>
            <Group gap={6}>
              <Box style={{ width: 14, height: 14, backgroundColor: '#9c36b5' }} />
              <Text size="xs" fw={500}>Projetos</Text>
            </Group>
          </Group>

          {/* Render the Custom High-fidelity Graph Rows */}
          <Box style={{ display: 'flex', flexDirection: 'column', gap: '4px', minHeight: '180px' }}>
            <div style={{ height: '240px', width: '100%', position: 'relative', display: 'flex', borderBottom: '1px solid var(--mantine-color-default-border)' }}>
              
              {/* Y-Axis lines and numbers */}
              <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', pointerEvents: 'none' }}>
                {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                  const val = Math.round(chartMaxValue * (1 - ratio));
                  return (
                    <div key={idx} style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'flex-start', borderTop: ratio > 0 ? '1px dashed var(--mantine-color-default-border)' : '0' }}>
                      <Text size="10px" c="dimmed" style={{ position: 'absolute', left: 4, top: ratio === 1 ? -16 : -4, zIndex: 10, backgroundColor: 'var(--mantine-color-body)', padding: '0 4px', borderRadius: '2px' }}>
                        {val}
                      </Text>
                    </div>
                  );
                })}
              </div>

              {/* Chart Bars Grid */}
              <div style={{ display: 'flex', width: '100%', paddingLeft: '40px', justifyContent: 'space-around', alignItems: 'flex-end', zIndex: 2, height: '100%', position: 'relative' }}>
                {chartData.map((item, index) => {
                  const demandsHeight = `${Math.max(3, (item.demands / chartMaxValue) * 100)}%`;
                  const purchasesHeight = `${Math.max(3, (item.purchases / chartMaxValue) * 100)}%`;
                  const projectsHeight = `${Math.max(3, (item.projects / chartMaxValue) * 100)}%`;

                  return (
                    <Box key={index} style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                      
                      {/* Bars Group */}
                      <Group gap={4} wrap="nowrap" align="flex-end" style={{ height: '90%', width: '80%', maxWidth: '120px', justifyContent: 'center' }}>
                        {/* Demanda Bar */}
                        <Tooltip label={`Demandas: ${item.demands}`} withArrow position="top">
                          <Box 
                            style={{ 
                              width: '24%', 
                              minWidth: '5px',
                              height: demandsHeight, 
                              backgroundColor: '#228be6',
                              transition: 'height 0.3s ease',
                              cursor: 'pointer'
                            }} 
                            className="hover:brightness-95 hover:shadow-xs"
                          >
                            {item.demands > 0 && (
                              <Text size="9px" fw={700} c="white" ta="center" pt={4} style={{ display: 'block', overflow: 'hidden', textOverflow: 'clip', whiteSpace: 'nowrap' }}>
                                {item.demands}
                              </Text>
                            )}
                          </Box>
                        </Tooltip>

                        {/* Compras Bar */}
                        <Tooltip label={`Compras: ${item.purchases}`} withArrow position="top">
                          <Box 
                            style={{ 
                              width: '24%', 
                              minWidth: '5px',
                              height: purchasesHeight, 
                              backgroundColor: '#f76707',
                              transition: 'height 0.3s ease',
                              cursor: 'pointer'
                            }} 
                            className="hover:brightness-95 hover:shadow-xs"
                          >
                            {item.purchases > 0 && (
                              <Text size="9px" fw={700} c="white" ta="center" pt={4} style={{ display: 'block', overflow: 'hidden', textOverflow: 'clip', whiteSpace: 'nowrap' }}>
                                {item.purchases}
                              </Text>
                            )}
                          </Box>
                        </Tooltip>

                        {/* Projetos Bar */}
                        <Tooltip label={`Projetos: ${item.projects}`} withArrow position="top">
                          <Box 
                            style={{ 
                              width: '24%', 
                              minWidth: '5px',
                              height: projectsHeight, 
                              backgroundColor: '#9c36b5',
                              transition: 'height 0.3s ease',
                              cursor: 'pointer'
                            }} 
                            className="hover:brightness-95 hover:shadow-xs"
                          >
                            {item.projects > 0 && (
                              <Text size="9px" fw={700} c="white" ta="center" pt={4} style={{ display: 'block', overflow: 'hidden', textOverflow: 'clip', whiteSpace: 'nowrap' }}>
                                {item.projects}
                              </Text>
                            )}
                          </Box>
                        </Tooltip>
                      </Group>

                      {/* X-Axis Month Indicator */}
                      <Text size="xs" fw={600} mt="xs" align="center" style={{ width: '100%', wordBreak: 'break-all' }}>
                        {item.label}
                      </Text>
                    </Box>
                  );
                })}
              </div>
            </div>
          </Box>
        </Box>
      </Paper>

      {/* Visual panels segment - Grid for breakdowns */}
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
        
        {/* Left Side: Situação de Demandas and Projetos Prioridade */}
        <Stack gap="md">
          {/* 1. Demand Status Breakdown */}
          <Paper p="xl" withBorder radius={0}>
            <Title order={4} size="h5" mb="xs" display="flex" style={{ alignItems: 'center', gap: '6px' }}>
              <IconAlertCircle size={18} className="text-blue-600" /> Distribuição das Demandas por Situação
            </Title>
            <Text size="xs" c="dimmed" mb="lg">Proporção das demandas ativas divididas pelo estado atual no fluxo institucional.</Text>

            <Stack gap="sm">
              {demandsByStatus.length === 0 ? (
                <Text size="sm" c="dimmed" ta="center" py="md">Nenhuma demanda registrada.</Text>
              ) : (
                demandsByStatus.map(st => (
                  <div key={st.name}>
                    <Group justify="space-between" mb={3} wrap="nowrap">
                      <Text size="xs" fw={600} truncate>{st.name}</Text>
                      <Group gap={6}>
                        <Badge size="xs" variant="light" color="blue" radius={0}>{st.count} un</Badge>
                        <Text size="xs" c="dimmed">{st.percent}%</Text>
                      </Group>
                    </Group>
                    <Progress value={st.percent} color="blue" size="sm" radius={0} />
                  </div>
                ))
              )}
            </Stack>
          </Paper>

          {/* 2. Project Priority Breakdown */}
          <Paper p="xl" withBorder radius={0}>
            <Title order={4} size="h5" mb="xs" display="flex" style={{ alignItems: 'center', gap: '6px' }}>
              <IconCategory size={18} className="text-grape-600" /> Prioridade dos Projetos
            </Title>
            <Text size="xs" c="dimmed" mb="lg">Concentração de prioridades atribuída a todos os planos de ação ativos.</Text>

            {filteredProjects.length === 0 ? (
              <Text size="sm" c="dimmed" ta="center" py="md">Nenhum projeto registrado.</Text>
            ) : (
              <Grid align="center" justify="center">
                <Grid.Col span={4}>
                  <Stack gap={10} style={{ alignSelf: 'center' }}>
                    <div>
                      <Group gap={6}>
                        <Box style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: '#fa5252' }} />
                        <Text size="xs" fw={700}>Alta</Text>
                      </Group>
                      <Text size="sm" ml={16} fw={600}>{projectsByPriority.alta.count} ({projectsByPriority.alta.percent}%)</Text>
                    </div>
                    <div>
                      <Group gap={6}>
                        <Box style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: '#fcc419' }} />
                        <Text size="xs" fw={700}>Média</Text>
                      </Group>
                      <Text size="sm" ml={16} fw={600}>{projectsByPriority.media.count} ({projectsByPriority.media.percent}%)</Text>
                    </div>
                    <div>
                      <Group gap={6}>
                        <Box style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: '#868e96' }} />
                        <Text size="xs" fw={700}>Baixa</Text>
                      </Group>
                      <Text size="sm" ml={16} fw={600}>{projectsByPriority.baixa.count} ({projectsByPriority.baixa.percent}%)</Text>
                    </div>
                  </Stack>
                </Grid.Col>
                
                <Grid.Col span={8} style={{ display: 'flex', justifyContent: 'center' }}>
                  <RingProgress
                    size={160}
                    thickness={16}
                    radius={0}
                    sections={[
                      { value: projectsByPriority.alta.percent, color: 'red', tooltip: `Alta: ${projectsByPriority.alta.count} projetos` },
                      { value: projectsByPriority.media.percent, color: 'yellow', tooltip: `Média: ${projectsByPriority.media.count} projetos` },
                      { value: projectsByPriority.baixa.percent, color: 'gray', tooltip: `Baixa: ${projectsByPriority.baixa.count} projetos` },
                    ]}
                    label={
                      <Stack gap={0} align="center">
                        <Text size="lg" fw={800} ta="center">{filteredProjects.length}</Text>
                        <Text size="10px" c="dimmed" ta="center">Projetos</Text>
                      </Stack>
                    }
                  />
                </Grid.Col>
              </Grid>
            )}
          </Paper>
        </Stack>

        {/* Right Side: Top Requesters and Top Types */}
        <Stack gap="md">
          {/* 3. Requesters ranking */}
          <Paper p="xl" withBorder radius={0}>
            <Title order={4} size="h5" mb="xs" display="flex" style={{ alignItems: 'center', gap: '6px' }}>
              <IconBuilding size={18} className="text-orange-600" /> Principais Requisitantes (Top 5)
            </Title>
            <Text size="xs" c="dimmed" mb="lg">Quem mais abre demandas cadastradas no ecossistema.</Text>

            <Stack gap="sm">
              {topRequesters.length === 0 ? (
                <Text size="sm" c="dimmed" ta="center" py="md">Dados insuficientes.</Text>
              ) : (
                topRequesters.map((req, idx) => (
                  <div key={req.name}>
                    <Group justify="space-between" mb={3} wrap="nowrap">
                      <Group gap="xs" wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
                        <Text size="xs" fw={700} c="dimmed" style={{ width: '18px' }}>#{idx+1}</Text>
                        <Text size="xs" fw={600} truncate>{req.name}</Text>
                      </Group>
                      <Group gap={6}>
                        <Badge size="xs" color="orange" variant="light" radius={0}>{req.count} demandas</Badge>
                        <Text size="xs" c="dimmed">{req.percent}%</Text>
                      </Group>
                    </Group>
                    {/* Background visual track */}
                    <Progress value={req.percent} color="orange" size="sm" radius={0} />
                  </div>
                ))
              )}
            </Stack>
          </Paper>

          {/* 4. Types breakdown */}
          <Paper p="xl" withBorder radius={0}>
            <Title order={4} size="h5" mb="xs" display="flex" style={{ alignItems: 'center', gap: '6px' }}>
              <IconClipboardList size={18} className="text-emerald-600" /> Tipos de Demanda mais Comuns (Top 5)
            </Title>
            <Text size="xs" c="dimmed" mb="lg">Foco setorial ou metodológico das solicitações encaminhadas.</Text>

            <Stack gap="sm">
              {topTypes.length === 0 ? (
                <Text size="sm" c="dimmed" ta="center" py="md">Dados insuficientes.</Text>
              ) : (
                topTypes.map((tp, idx) => (
                  <div key={tp.name}>
                    <Group justify="space-between" mb={3} wrap="nowrap">
                      <Group gap="xs" wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
                        <Text size="xs" fw={700} c="dimmed" style={{ width: '18px' }}>#{idx+1}</Text>
                        <Text size="xs" fw={600} truncate>{tp.name}</Text>
                      </Group>
                      <Group gap={6}>
                        <Badge size="xs" color="teal" variant="light" radius={0}>{tp.count} un</Badge>
                        <Text size="xs" c="dimmed">{tp.percent}%</Text>
                      </Group>
                    </Group>
                    <Progress value={tp.percent} color="teal" size="sm" radius={0} />
                  </div>
                ))
              )}
            </Stack>
          </Paper>
        </Stack>

      </SimpleGrid>

      {/* NEW: Core Workflow Duration & Cycle Time Analytics Section */}
      <Paper p="xl" withBorder radius={0} mt="sm">
        <Group align="flex-start" justify="space-between" mb="xs" wrap="nowrap">
          <div>
            <Group gap="xs" align="center">
              <IconGitBranch size={22} className="text-purple-700" />
              <Title order={3} size="h3" fw={800}>⏱️ Duração e Ciclo de Vida dos Fluxos</Title>
            </Group>
            <Text size="xs" c="dimmed" mt={4}>
              Métricas de performance temporal para cada fluxo de trabalho padrão instanciado em projetos. 
              Calculado como a diferença em dias entre o início da etapa inicial e o término da última etapa vinculada.
            </Text>
          </div>
        </Group>

        {flowAnalytics.flowsSummary.length === 0 ? (
          <Paper p="xl" py="lg" withBorder bg="var(--mantine-color-default-hover)" style={{ borderStyle: 'dashed' }} radius={0} mt="lg">
            <Stack align="center" gap="xs">
              <IconHourglassLow size={40} className="text-gray-400" />
              <Text size="sm" fw={700} c="dimmed" ta="center">Nenhum fluxo de trabalho instanciado ainda.</Text>
              <Text size="xs" c="dimmed" ta="center" style={{ maxWidth: '480px' }}>
                Vincule fluxogramas padronizados nos seus Projetos ativos para que as métricas de tempo de execução e eficiência sejam automaticamente calculadas aqui.
              </Text>
            </Stack>
          </Paper>
        ) : (
          <Stack gap="xl" mt="lg">
            {/* Aggregate Flow KPIs */}
            <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
              <Paper p="md" withBorder radius={0} bg="var(--mantine-color-default-hover)">
                <Group gap={12}>
                  <ThemeIcon color="grape" size="lg" radius={0} variant="light">
                    <IconGitBranch size={18} />
                  </ThemeIcon>
                  <div>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Fluxos Aplicados</Text>
                    <Title order={4} size="h3" fw={900}>{flowAnalytics.totalInstances}</Title>
                    <Text size="10px" c="dimmed">Vinculados em {flowAnalytics.totalLinkedProjects} projetos distintos</Text>
                  </div>
                </Group>
              </Paper>

              <Paper p="md" withBorder radius={0} bg="var(--mantine-color-default-hover)">
                <Group gap={12}>
                  <ThemeIcon color="indigo" size="lg" radius={0} variant="light">
                    <IconClock size={18} />
                  </ThemeIcon>
                  <div>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Média Geral do Ciclo</Text>
                    <Title order={4} size="h3" fw={900} c="indigo">{flowAnalytics.overallAvgDuration} dias</Title>
                    <Text size="10px" c="dimmed">Tempo esperado dos fluxogramas combinados</Text>
                  </div>
                </Group>
              </Paper>

              <Paper p="md" withBorder radius={0} bg="var(--mantine-color-default-hover)">
                <Group gap={12}>
                  <ThemeIcon color="teal" size="lg" radius={0} variant="light">
                    <IconListNumbers size={18} />
                  </ThemeIcon>
                  <div>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Fluxo Mais Rápido (Média)</Text>
                    {flowAnalytics.shortestFlow ? (
                      <div>
                        <Title order={4} size="h3" fw={900} c="teal">{flowAnalytics.shortestFlow.avg} dias</Title>
                        <Text size="10px" c="dimmed" truncate style={{ maxWidth: '180px' }} title={flowAnalytics.shortestFlow.name}>
                          {flowAnalytics.shortestFlow.name}
                        </Text>
                      </div>
                    ) : (
                      <Title order={4} size="h3" fw={900} c="dimmed">-</Title>
                    )}
                  </div>
                </Group>
              </Paper>
            </SimpleGrid>

            {/* Grid Breakdown of individual Flow Models and active Instantiated projects */}
            <Grid gutter="md">
              {/* Column 1: Performance of Each Flow Model (Definitions) */}
              <Grid.Col span={{ base: 12, lg: 6 }}>
                <Paper p="md" withBorder radius={0} h="100%">
                  <Title order={4} size="h5" mb="sm">
                    💼 Desempenho de Modelos de Fluxos
                  </Title>
                  <Text size="xs" c="dimmed" mb="lg">
                    Consolidado de duração dos modelos cadastrados em todas as suas execuções de projeto.
                  </Text>

                  <Stack gap="md">
                    {flowAnalytics.flowsSummary.map(flow => (
                      <Paper key={flow.id} p="xs" withBorder radius={0} style={{ position: 'relative' }}>
                        <Group justify="space-between" align="flex-start" wrap="nowrap" mb={6}>
                          <div>
                            <Text size="xs" fw={700} c="teal" truncate style={{ maxWidth: '280px' }}>
                              {flow.name}
                            </Text>
                            <Text size="10px" c="dimmed" lineClamp={1}>
                              {flow.description || 'Sem descrição cadastrada.'}
                            </Text>
                          </div>
                          <Badge color="grape" variant="light" size="xs" radius={0}>
                            {flow.count} {flow.count === 1 ? 'projeto' : 'projetos'}
                          </Badge>
                        </Group>

                        <SimpleGrid cols={3} mb="sm" spacing="xs">
                          <div>
                            <Text size="9px" c="dimmed" tt="uppercase" fw={700}>Duração Média</Text>
                            <Text size="sm" fw={800}>{flow.avgDuration} dias</Text>
                          </div>
                          <div>
                            <Text size="9px" c="dimmed" tt="uppercase" fw={700}>Amplitude Ciclo</Text>
                            <Text size="10px" fw={600} c="dimmed">
                              {flow.minDuration === flow.maxDuration 
                                ? `${flow.minDuration} dias` 
                                : `${flow.minDuration} a ${flow.maxDuration} dias`}
                            </Text>
                          </div>
                          <div>
                            <Text size="9px" c="dimmed" tt="uppercase" fw={700}>Conclusão</Text>
                            <Text size="sm" fw={800} c="teal">{flow.completedCount} / {flow.count}</Text>
                          </div>
                        </SimpleGrid>

                        <Stack gap={2}>
                          <Group justify="space-between" size="xs">
                            <Text size="9px" c="dimmed" fw={500}>Progresso Médio do Fluxo</Text>
                            <Text size="9px" fw={700}>{flow.avgFlowProgress}%</Text>
                          </Group>
                          <Progress value={flow.avgFlowProgress} size="xs" color="teal" radius={0} />
                        </Stack>
                      </Paper>
                    ))}
                  </Stack>
                </Paper>
              </Grid.Col>

              {/* Column 2: Individual Projects Track list */}
              <Grid.Col span={{ base: 12, lg: 6 }}>
                <Paper p="md" withBorder radius={0} h="100%">
                  <Title order={4} size="h5" mb="sm">
                    📊 Projetos e Tempos de Execução Atuais
                  </Title>
                  <Text size="xs" c="dimmed" mb="lg">
                    Relação individualizada de prazos e duração para cada instância de fluxo vinculada.
                  </Text>

                  <Stack gap="xs" style={{ maxHeight: '360px', overflowY: 'auto', paddingRight: '4px' }}>
                    {flowAnalytics.flowsSummary.flatMap(flowModel => 
                      flowModel.instances.map((inst, index) => (
                        <Paper key={`${flowModel.id}_${inst.project.id}_${index}`} p="xs" withBorder radius={0} bg="var(--mantine-color-default-hover)">
                          <Group justify="space-between" align="center" wrap="nowrap" mb={4}>
                            <Text size="xs" fw={700} truncate style={{ maxWidth: '240px' }} title={inst.project.name}>
                              {inst.project.name}
                            </Text>
                            <Badge 
                              size="xs" 
                              color={inst.isCompleted ? 'teal' : 'orange'} 
                              variant="filled" 
                              radius={0}
                            >
                              {inst.isCompleted ? 'Concluído' : 'Ativo'}
                            </Badge>
                          </Group>

                          <Group justify="space-between" align="center" wrap="nowrap">
                            <Group gap={6} align="center">
                              <IconCalendar size={12} className="text-gray-500" />
                              <Text size="10px" c="dimmed" fontFamily="monospace">
                                {dayjs(inst.startDate).format('DD/MM/YYYY')} - {dayjs(inst.endDate).format('DD/MM/YYYY')}
                              </Text>
                            </Group>
                            <Group gap={4}>
                              <IconClock size={12} className="text-purple-600" />
                              <Text size="11px" fw={700} c="purple">
                                {inst.durationDays} {inst.durationDays === 1 ? 'dia' : 'dias'}
                              </Text>
                            </Group>
                          </Group>

                          <Group gap={4} wrap="nowrap" mt={8} align="center">
                            <Text size="9px" c="dimmed" style={{ flexShrink: 0 }}>Modelo: {flowModel.name}</Text>
                            <Divider style={{ flex: 1 }} variant="dotted" />
                            <Text size="9px" fw={700}>{inst.avgProgress}%</Text>
                          </Group>
                          <Progress value={inst.avgProgress} size={3} color={inst.isCompleted ? 'teal' : 'purple'} radius={0} mt={2} />
                        </Paper>
                      ))
                    )}
                  </Stack>
                </Paper>
              </Grid.Col>
            </Grid>
          </Stack>
        )}
      </Paper>

      {/* User Tags Performance Section */}
      <Paper p="xl" withBorder radius={0} mt="sm">
        <Group align="flex-start" justify="space-between" mb="xs" wrap="nowrap">
          <div>
            <Group gap="xs" align="center">
              <IconTag size={22} className="text-blue-700" />
              <Title order={3} size="h3" fw={800}>🏷️ Desempenho por Etiqueta de Usuário</Title>
            </Group>
            <Text size="xs" c="dimmed" mt={4}>
              Métricas de execução e produtividade das tarefas associadas às etiquetas de usuários. 
              Acompanhe o volume de tarefas concluídas, pendentes, atrasadas e a taxa de sucesso de cada colaborador ou etiqueta.
            </Text>
          </div>
        </Group>

        {userTagsAnalytics.tagsData.length === 0 ? (
          <Paper p="xl" py="lg" withBorder bg="var(--mantine-color-default-hover)" style={{ borderStyle: 'dashed' }} radius={0} mt="lg">
            <Stack align="center" gap="xs">
              <IconTag size={40} className="text-gray-400" />
              <Text size="sm" fw={700} c="dimmed" ta="center">Nenhuma etiqueta de usuário cadastrada ou com tarefas.</Text>
              <Text size="xs" c="dimmed" ta="center" style={{ maxWidth: '480px' }}>
                Crie etiquetas do tipo usuário no sistema e vincule-as às tarefas dos projetos para gerar métricas de desempenho individuais.
              </Text>
            </Stack>
          </Paper>
        ) : (
          <Stack gap="xl" mt="lg">
            {/* Aggregate Tags KPIs */}
            <SimpleGrid cols={{ base: 1, sm: 4 }} spacing="md">
              <Paper p="md" withBorder radius={0} bg="var(--mantine-color-default-hover)">
                <Group gap={12}>
                  <ThemeIcon color="blue" size="lg" radius={0} variant="light">
                    <IconTag size={18} />
                  </ThemeIcon>
                  <div>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Tarefas Totais</Text>
                    <Title order={4} size="h3" fw={900}>{userTagsAnalytics.totalTasksUserTags}</Title>
                    <Text size="10px" c="dimmed">Vinculadas a etiquetas de usuário</Text>
                  </div>
                </Group>
              </Paper>

              <Paper p="md" withBorder radius={0} bg="var(--mantine-color-default-hover)">
                <Group gap={12}>
                  <ThemeIcon color="teal" size="lg" radius={0} variant="light">
                    <IconCheck size={18} />
                  </ThemeIcon>
                  <div>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Concluídas</Text>
                    <Title order={4} size="h3" fw={900} c="teal">{userTagsAnalytics.totalCompletedUserTags}</Title>
                    <Text size="10px" c="dimmed">Métricas de sucesso agregadas</Text>
                  </div>
                </Group>
              </Paper>

              <Paper p="md" withBorder radius={0} bg="var(--mantine-color-default-hover)">
                <Group gap={12}>
                  <ThemeIcon color="yellow" size="lg" radius={0} variant="light">
                    <IconHourglassLow size={18} />
                  </ThemeIcon>
                  <div>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Pendentes</Text>
                    <Title order={4} size="h3" fw={900} c="yellow">{userTagsAnalytics.totalPendingUserTags}</Title>
                    <Text size="10px" c="dimmed">Trabalhos em andamento</Text>
                  </div>
                </Group>
              </Paper>

              <Paper p="md" withBorder radius={0} bg="var(--mantine-color-default-hover)">
                <Group gap={12}>
                  <ThemeIcon color="red" size="lg" radius={0} variant="light">
                    <IconAlertCircle size={18} />
                  </ThemeIcon>
                  <div>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Atrasadas</Text>
                    <Title order={4} size="h3" fw={900} c="red">{userTagsAnalytics.totalOverdueUserTags}</Title>
                    <Text size="10px" c="dimmed">Atenção requerida imediata</Text>
                  </div>
                </Group>
              </Paper>
            </SimpleGrid>

            {/* Performance breakdown table */}
            <Paper withBorder radius={0} style={{ overflowX: 'auto' }}>
              <Table striped highlightOnHover>
                <Table.Thead>
                  <Table.Tr style={{ backgroundColor: 'var(--mantine-color-default-hover)' }}>
                    <Table.Th style={{ width: '220px' }}>Etiqueta de Usuário</Table.Th>
                    <Table.Th style={{ width: '120px', textAlign: 'center' }}>Total</Table.Th>
                    <Table.Th style={{ width: '120px', textAlign: 'center' }}>Concluídas</Table.Th>
                    <Table.Th style={{ width: '120px', textAlign: 'center' }}>Pendentes</Table.Th>
                    <Table.Th style={{ width: '120px', textAlign: 'center' }}>Atrasadas</Table.Th>
                    <Table.Th style={{ width: '200px' }}>Progresso / Taxa de Conclusão</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {userTagsAnalytics.tagsData.map(({ tag, total, completed, overdue, pending, pendingOnTime, completionRate }) => (
                    <Table.Tr key={tag.id}>
                      <Table.Td>
                        <Badge 
                          size="md" 
                          variant="filled" 
                          color={tag.color || 'gray'} 
                          radius={0}
                          styles={{
                            root: { height: '24px' },
                            label: { color: getContrastColor(tag.color || '#868e96'), fontWeight: 700 }
                          }}
                        >
                          {tag.name}
                        </Badge>
                      </Table.Td>
                      <Table.Td style={{ textAlign: 'center', fontWeight: 600 }}>{total}</Table.Td>
                      <Table.Td style={{ textAlign: 'center' }}>
                        <Group justify="center" gap={4}>
                          <Text size="sm" fw={600} c={completed > 0 ? 'teal' : 'dimmed'}>{completed}</Text>
                          {completed > 0 && <IconCheck size={14} className="text-teal-600" />}
                        </Group>
                      </Table.Td>
                      <Table.Td style={{ textAlign: 'center' }}>
                        <Text size="sm" fw={600} c={pending > 0 ? 'yellow' : 'dimmed'}>{pending}</Text>
                      </Table.Td>
                      <Table.Td style={{ textAlign: 'center' }}>
                        <Group justify="center" gap={4}>
                          <Text size="sm" fw={600} c={overdue > 0 ? 'red' : 'dimmed'}>{overdue}</Text>
                          {overdue > 0 && <IconAlertCircle size={14} className="text-red-600" />}
                        </Group>
                      </Table.Td>
                      <Table.Td>
                        <Stack gap={4}>
                          <Group justify="space-between" gap={0}>
                            <Text size="xs" fw={700} c={completionRate === 100 ? 'teal' : undefined}>
                              {completionRate}%
                            </Text>
                          </Group>
                          <Progress 
                            value={completionRate} 
                            size="sm" 
                            color={completionRate === 100 ? 'teal' : 'blue'} 
                            radius={0} 
                            animated={completionRate > 0 && completionRate < 100}
                          />
                        </Stack>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Paper>
          </Stack>
        )}
      </Paper>
    </Stack>
  );
}
