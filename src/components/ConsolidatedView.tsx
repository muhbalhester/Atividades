import { useState, useMemo } from 'react';
import { 
  Table, 
  Tooltip, 
  TextInput, 
  Group, 
  Badge, 
  Select, 
  ScrollArea, 
  Text, 
  Box, 
  Card, 
  Title,
  Button,
  Grid
} from '@mantine/core';
import { 
  IconSearch, 
  IconFolder, 
  IconExternalLink
} from '@tabler/icons-react';
import { Project, Demand, Task, ProjectComment, Tag } from '../types';

interface ConsolidatedRow {
  key: string;
  demanda: string;
  compra: string;
  modalidade: string;
  sei: string;
  objeto: string;
  demandante: string;
  comprador: string;
  diario: string;
  atividadeAtual: string;
  prioridade: string;
  project?: Project;
  liveDemand: Demand;
}

interface ConsolidatedViewProps {
  projects: Project[];
  demands: Demand[];
  tasks: Task[];
  comments: ProjectComment[];
  tags: Tag[];
  onOpenProject: (projectId: string) => void;
}

export default function ConsolidatedView({ 
  projects, 
  demands, 
  tasks, 
  comments, 
  tags, 
  onOpenProject 
}: ConsolidatedViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [demandanteFilter, setDemandanteFilter] = useState('all');
  const [prioridadeFilter, setPrioridadeFilter] = useState('all');
  const [associationFilter, setAssociationFilter] = useState('all'); // all, with_project, without_project

  // Build consolidated row array solely from live databases
  const consolidatedData = useMemo<ConsolidatedRow[]>(() => {
    return demands
      .filter(d => !d.archived)
      .map((demand) => {
      // Find associated project
      const associatedProject = projects.find(p => 
        p.id === demand.projectId || 
        demand.projectId === p.id ||
        p.demandIds?.includes(demand.id) || 
        p.demandIds?.includes(demand.id.replace(/\//g, '_'))
      );

      // Comprador: fill with name of tag 'user' if associated project contains such a tag in any tasks
      let compradorStr = '-';
      let modalidadeStr = '-';
      if (associatedProject) {
        const projectTasks = tasks.filter(t => t.projectId === associatedProject.id);
        const userTagNames = tags.filter(tag => tag.type === 'user').map(tag => tag.name);
        const processTagNames = tags.filter(tag => tag.type === 'process').map(tag => tag.name);
        
        const projectUserTags = new Set<string>();
        const projectProcessTags = new Set<string>();

        projectTasks.forEach(task => {
          if (task.tags) {
            task.tags.forEach(tagName => {
              if (userTagNames.includes(tagName)) {
                projectUserTags.add(tagName);
              }
              if (processTagNames.includes(tagName)) {
                projectProcessTags.add(tagName);
              }
            });
          }
        });
        
        if (projectUserTags.size > 0) {
          compradorStr = Array.from(projectUserTags).join(', ');
        }
        if (projectProcessTags.size > 0) {
          modalidadeStr = Array.from(projectProcessTags).join(', ');
        }
      }

      // Diário/Histórico: most recent comment of the associated project
      let lastCommentStr = '-';
      if (associatedProject) {
        const projectComments = comments.filter(c => c.projectId === associatedProject.id);
        if (projectComments.length > 0) {
          const sortedComments = [...projectComments].sort((a, b) => {
            const timeA = a.createdAt?.toDate?.()?.getTime() || a.createdAt?.seconds || 0;
            const timeB = b.createdAt?.toDate?.()?.getTime() || b.createdAt?.seconds || 0;
            return timeB - timeA;
          });
          lastCommentStr = sortedComments[0]?.text || '-';
        }
      }
      
      // Fallback to demand observations if no project comments exist
      const diaryText = (lastCommentStr !== '-') ? lastCommentStr : (demand.observations || '-');

      // Atividade Atual: oldest unfinished task on associated project
      let oldestUnfinishedTaskStr = '-';
      if (associatedProject) {
        const projectTasks = tasks.filter(t => t.projectId === associatedProject.id);
        const unfinishedTasks = projectTasks.filter(t => t.progress < 100);
        if (unfinishedTasks.length > 0) {
          const sortedTasks = [...unfinishedTasks].sort((a, b) => {
            const timeA = a.startDate?.toDate?.()?.getTime() || a.createdAt?.toDate?.()?.getTime() || a.startDate?.seconds || 0;
            const timeB = b.startDate?.toDate?.()?.getTime() || b.createdAt?.toDate?.()?.getTime() || b.startDate?.seconds || 0;
            return timeA - timeB;
          });
          oldestUnfinishedTaskStr = sortedTasks[0]?.title || '-';
        }
      }

      const formattedDemanda = demand.id.replace(/_/g, '/');

      return {
        key: demand.id,
        demanda: formattedDemanda,
        compra: demand.purchases && demand.purchases.length > 0
          ? demand.purchases.join(', ')
          : '-',
        modalidade: modalidadeStr,
        sei: demand.seiProcessUrl || '-',
        objeto: demand.purpose || '-',
        demandante: demand.requester || '-',
        comprador: compradorStr,
        diario: diaryText,
        atividadeAtual: oldestUnfinishedTaskStr,
        prioridade: associatedProject 
          ? (associatedProject.priority.charAt(0).toUpperCase() + associatedProject.priority.slice(1)) 
          : '-',
        project: associatedProject,
        liveDemand: demand
      };
    });
  }, [demands, projects, tasks, comments, tags]);

  // Extract unique filters options
  const demandanteOptions = useMemo(() => {
    const set = new Set<string>();
    consolidatedData.forEach(row => {
      if (row.demandante && row.demandante !== '-') {
        set.add(row.demandante);
      }
    });
    return Array.from(set).sort();
  }, [consolidatedData]);

  // Apply filters and searches
  const filteredRows = useMemo(() => {
    return consolidatedData.filter(row => {
      // Search Box text
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch = !searchTerm || 
        row.demanda.toLowerCase().includes(searchLower) ||
        row.compra.toLowerCase().includes(searchLower) ||
        row.modalidade.toLowerCase().includes(searchLower) ||
        row.sei.toLowerCase().includes(searchLower) ||
        row.objeto.toLowerCase().includes(searchLower) ||
        row.demandante.toLowerCase().includes(searchLower) ||
        row.comprador.toLowerCase().includes(searchLower) ||
        row.diario.toLowerCase().includes(searchLower) ||
        row.atividadeAtual.toLowerCase().includes(searchLower);

      // Demandante Filter dropdown
      const matchesDemandante = demandanteFilter === 'all' || row.demandante === demandanteFilter;

      // Prioridade Filter dropdown
      const matchesPrioridade = prioridadeFilter === 'all' || 
        (prioridadeFilter.toLowerCase() === row.prioridade.toLowerCase());

      // Association Filter dropdown
      let matchesAssociation = true;
      if (associationFilter === 'with_project') {
        matchesAssociation = !!row.project;
      } else if (associationFilter === 'without_project') {
        matchesAssociation = !row.project;
      }

      return matchesSearch && matchesDemandante && matchesPrioridade && matchesAssociation;
    });
  }, [consolidatedData, searchTerm, demandanteFilter, prioridadeFilter, associationFilter]);

  // Truncated Cell with clean tooltip styling for Mantine
  const TruncatedCell = ({ text, maxWidth = 180 }: { text: string; maxWidth?: number }) => {
    if (!text || text === '-') {
      return <Text size="xs" c="dimmed" ta="center">-</Text>;
    }
    return (
      <Tooltip 
        label={
          <Box style={{ maxWidth: 350, whiteSpace: 'pre-line' }}>
            <Text size="xs">{text}</Text>
          </Box>
        }
        withArrow 
        position="top" 
        transitionProps={{ duration: 150 }}
        multiline
      >
        <Box style={{ maxWidth: maxWidth, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          <Text size="xs">{text}</Text>
        </Box>
      </Tooltip>
    );
  };

  return (
    <Card shadow="xs" p="md" radius={0} withBorder style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Group justify="space-between" mb="md">
        <Box>
          <Group gap="xs">
            <Title order={3}>Visão Consolidada</Title>
            <Badge color="blue" radius={0}>Geral</Badge>
          </Group>
          <Text size="xs" c="dimmed">
            Consolidando dados das demandas do banco de dados e vinculando informações em tempo real de projetos.
          </Text>
        </Box>
        <Group gap="xs">
          <Badge size="lg" color="blue" radius={0} variant="light">
            {filteredRows.length} de {consolidatedData.length} Demandas
          </Badge>
        </Group>
      </Group>

      {/* Modern Filter Panel */}
      <Grid mb="md" gutter="xs">
        <Grid.Col span={{ base: 12, sm: 4 }}>
          <TextInput
            placeholder="Buscar por demanda, compra, objeto, diário, atividade..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.currentTarget.value)}
            leftSection={<IconSearch size={16} />}
            radius={0}
            size="xs"
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 3 }}>
          <Select
            placeholder="Demandante"
            value={demandanteFilter === 'all' ? null : demandanteFilter}
            onChange={(val) => setDemandanteFilter(val || 'all')}
            data={['all', ...demandanteOptions].map(r => ({ value: r, label: r === 'all' ? 'Todos Demandantes' : r }))}
            radius={0}
            size="xs"
            clearable
          />
        </Grid.Col>
        <Grid.Col span={{ base: 6, sm: 2.5 }}>
          <Select
            placeholder="Prioridade"
            value={prioridadeFilter === 'all' ? null : prioridadeFilter}
            onChange={(val) => setPrioridadeFilter(val || 'all')}
            data={[
              { value: 'all', label: 'Todas Prioridades' },
              { value: 'Alta', label: 'Alta' },
              { value: 'Média', label: 'Média' },
              { value: 'Baixa', label: 'Baixa' }
            ]}
            radius={0}
            size="xs"
            clearable
          />
        </Grid.Col>
        <Grid.Col span={{ base: 6, sm: 2.5 }}>
          <Select
            placeholder="Vínculo com Projeto"
            value={associationFilter}
            onChange={(val) => setAssociationFilter(val || 'all')}
            data={[
              { value: 'all', label: 'Todos Vínculos' },
              { value: 'with_project', label: 'Com Projeto Associado' },
              { value: 'without_project', label: 'Sem Projeto Associado' }
            ]}
            radius={0}
            size="xs"
          />
        </Grid.Col>
      </Grid>

      {/* Compact Responsive Scroll Table */}
      <Box style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <ScrollArea style={{ flex: 1 }} type="auto" offsetScrollbars>
          <Table 
            striped 
            highlightOnHover 
            withTableBorder 
            withColumnBorders 
            verticalSpacing="xs"
            horizontalSpacing="sm"
            style={{ minWidth: 1550, tableLayout: 'fixed' }}
          >
            <Table.Thead style={{ position: 'sticky', top: 0, zIndex: 10, background: 'var(--mantine-color-body)' }}>
              <Table.Tr>
                <Table.Th style={{ width: 120, position: 'sticky', left: 0, zIndex: 12, background: 'var(--mantine-color-body)', boxShadow: '2px 0 5px -2px rgba(0,0,0,0.15)' }}>Demanda</Table.Th>
                <Table.Th style={{ width: 120 }}>Compra</Table.Th>
                <Table.Th style={{ width: 140 }}>Modalidade</Table.Th>
                <Table.Th style={{ width: 180 }}>Processo SEI</Table.Th>
                <Table.Th style={{ width: 220 }}>Objeto</Table.Th>
                <Table.Th style={{ width: 140 }}>Demandante</Table.Th>
                <Table.Th style={{ width: 140 }}>Comprador</Table.Th>
                <Table.Th style={{ width: 320 }}>Diário/Histórico</Table.Th>
                <Table.Th style={{ width: 220 }}>Atividade Atual</Table.Th>
                <Table.Th style={{ width: 110 }}>Prioridade</Table.Th>
                <Table.Th style={{ width: 180 }}>Projeto Associado</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.length === 0 ? (
                <Table.Tr>
                  <Table.Td colSpan={11}>
                    <Text ta="center" size="sm" py="xl" c="dimmed">
                      Nenhuma demanda encontrada para os filtros ativos.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              ) : (
                filteredRows.map((row) => {
                  const hasProject = !!row.project;
                  
                  return (
                    <Table.Tr 
                      key={row.key} 
                      onClick={() => {
                        if (hasProject) {
                          onOpenProject(row.project!.id);
                        }
                      }}
                      style={{ 
                        cursor: hasProject ? 'pointer' : 'default',
                        transition: 'background-color 0.2s',
                        borderRadius: 0
                      }}
                      className={hasProject ? 'hover:bg-blue-50/20' : ''}
                    >
                      {/* Demanda code */}
                      <Table.Td style={{ position: 'sticky', left: 0, zIndex: 5, background: 'var(--mantine-color-body)', boxShadow: '2px 0 5px -2px rgba(0,0,0,0.15)' }}>
                        <Group gap={4} wrap="nowrap">
                          {hasProject && <IconFolder size={12} color="#228be6" />}
                          <Text size="xs" fw={hasProject ? 700 : 500} c={hasProject ? 'blue' : 'inherit'}>
                            {row.demanda || '-'}
                          </Text>
                        </Group>
                      </Table.Td>

                      {/* Compra */}
                      <Table.Td>
                        <TruncatedCell text={row.compra} maxWidth={110} />
                      </Table.Td>

                      {/* Modalidade */}
                      <Table.Td>
                        <TruncatedCell text={row.modalidade} maxWidth={130} />
                      </Table.Td>

                      {/* Processo SEI */}
                      <Table.Td>
                        <TruncatedCell text={row.sei} maxWidth={170} />
                      </Table.Td>

                      {/* Objeto */}
                      <Table.Td>
                        <TruncatedCell text={row.objeto} maxWidth={200} />
                      </Table.Td>

                      {/* Demandante */}
                      <Table.Td>
                        <TruncatedCell text={row.demandante} maxWidth={130} />
                      </Table.Td>

                      {/* Comprador */}
                      <Table.Td>
                        <TruncatedCell text={row.comprador} maxWidth={130} />
                      </Table.Td>

                      {/* Diário/Histórico */}
                      <Table.Td>
                        <TruncatedCell text={row.diario} maxWidth={300} />
                      </Table.Td>

                      {/* Atividade Atual */}
                      <Table.Td>
                        <TruncatedCell text={row.atividadeAtual} maxWidth={200} />
                      </Table.Td>

                      {/* Prioridade */}
                      <Table.Td>
                        {row.prioridade && row.prioridade !== '-' ? (
                          <Badge 
                            color={
                              row.prioridade.toLowerCase() === 'alta' ? 'red' : 
                              row.prioridade.toLowerCase() === 'média' || row.prioridade.toLowerCase() === 'media' ? 'yellow' : 'blue'
                            } 
                            size="xs" 
                            radius={0}
                          >
                            {row.prioridade}
                          </Badge>
                        ) : (
                          <Text size="xs" c="dimmed" ta="center">-</Text>
                        )}
                      </Table.Td>

                      {/* Associated Project Button */}
                      <Table.Td>
                        {hasProject ? (
                          <Tooltip label="Clique para abrir este projeto">
                            <Button 
                              variant="light" 
                              color="blue" 
                              size="xs" 
                              radius={0}
                              fullWidth
                              leftSection={<IconFolder size={12} />}
                              rightSection={<IconExternalLink size={10} />}
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenProject(row.project!.id);
                              }}
                              styles={{
                                root: { height: 24, paddingLeft: 6, paddingRight: 6 },
                                inner: { justifyContent: 'space-between' }
                              }}
                            >
                              <Box style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {row.project!.name}
                              </Box>
                            </Button>
                          </Tooltip>
                        ) : (
                          <Text size="xs" c="dimmed" fs="italic">Sem projeto</Text>
                        )}
                      </Table.Td>
                    </Table.Tr>
                  );
                })
              )}
            </Table.Tbody>
          </Table>
        </ScrollArea>
      </Box>
    </Card>
  );
}
