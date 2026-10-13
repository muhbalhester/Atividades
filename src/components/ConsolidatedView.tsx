import { useState, useMemo, useEffect } from 'react';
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
  Grid,
  SegmentedControl,
  Switch,
  Menu,
  Checkbox,
  Divider,
  Stack,
  MultiSelect
} from '@mantine/core';
import { 
  IconSearch, 
  IconFolder, 
  IconExternalLink,
  IconFilter,
  IconClock,
  IconAlertCircle,
  IconCheck,
  IconColumns
} from '@tabler/icons-react';
import { Project, Demand, Task, ProjectComment, Tag } from '../types';
import { db, getColName, useDbEnv } from '../firebase';
import { doc, onSnapshot, Timestamp } from 'firebase/firestore';
import { formatDateTimeSP } from '../utils';

interface SyncMetadata {
  lastSyncTime: Timestamp;
  lastSyncId: string;
}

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
  const env = useDbEnv();
  const [searchTerm, setSearchTerm] = useState('');
  const [demandanteFilter, setDemandanteFilter] = useState('all');
  const [prioridadeFilter, setPrioridadeFilter] = useState('all');
  const [associationFilter, setAssociationFilter] = useState('all'); // all, with_project, without_project

  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [purchasesFilter, setPurchasesFilter] = useState<string>('all');
  const [onlyChangedToBuying, setOnlyChangedToBuying] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [syncMeta, setSyncMeta] = useState<SyncMetadata | null>(null);

  const ALL_COLUMNS = useMemo(() => [
    { value: 'demanda', label: 'Demanda', width: 120 },
    { value: 'compra', label: 'Compra', width: 120 },
    { value: 'modalidade', label: 'Modalidade', width: 140 },
    { value: 'sei', label: 'Processo SEI', width: 180 },
    { value: 'objeto', label: 'Objeto', width: 220 },
    { value: 'demandante', label: 'Demandante', width: 140 },
    { value: 'comprador', label: 'Comprador', width: 140 },
    { value: 'diario', label: 'Diário/Histórico', width: 320 },
    { value: 'atividadeAtual', label: 'Atividade Atual', width: 220 },
    { value: 'prioridade', label: 'Prioridade', width: 110 },
    { value: 'projeto', label: 'Projeto Associado', width: 180 },
  ], []);

  const [visibleColumns, setVisibleColumns] = useState<string[]>(() => {
    const saved = localStorage.getItem('visibleColumnsConsolidated');
    return saved ? JSON.parse(saved) : ALL_COLUMNS.map(col => col.value);
  });

  useEffect(() => {
    localStorage.setItem('visibleColumnsConsolidated', JSON.stringify(visibleColumns));
  }, [visibleColumns, ALL_COLUMNS]);

  const tableMinWidth = useMemo(() => {
    let sum = 0;
    ALL_COLUMNS.forEach(col => {
      if (visibleColumns.includes(col.value)) {
        sum += col.width;
      }
    });
    return sum > 0 ? sum : 300;
  }, [visibleColumns, ALL_COLUMNS]);

  useEffect(() => {
    const unsubscribeMeta = onSnapshot(doc(db, getColName('metadata'), 'demandsSync'), (snapshot) => {
      if (snapshot.exists()) {
        setSyncMeta(snapshot.data() as SyncMetadata);
      }
    });
    return () => {
      unsubscribeMeta();
    };
  }, [env]);

  // Build consolidated row array solely from live databases
  const consolidatedData = useMemo<ConsolidatedRow[]>(() => {
    const rows: ConsolidatedRow[] = [];

    demands.forEach((demand) => {
      // Find all associated projects
      const associatedProjects = projects.filter(p => 
        p.id === demand.projectId || 
        (demand.projectIds && demand.projectIds.includes(p.id)) ||
        p.demandIds?.includes(demand.id) || 
        p.demandIds?.includes(demand.id.replace(/\//g, '_'))
      );

      const purchasesList = (demand.purchases && demand.purchases.length > 0) ? demand.purchases : [];

      const getProjectDetails = (proj: Project | null) => {
        let compradorStr = '-';
        let modalidadeStr = '-';
        if (proj) {
          const projectTasks = tasks.filter(t => t.projectId === proj.id);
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

        let lastCommentStr = '-';
        if (proj) {
          const projectComments = comments.filter(c => c.projectId === proj.id);
          if (projectComments.length > 0) {
            const sortedComments = [...projectComments].sort((a, b) => {
              const timeA = a.createdAt?.toDate?.()?.getTime() || a.createdAt?.seconds || 0;
              const timeB = b.createdAt?.toDate?.()?.getTime() || b.createdAt?.seconds || 0;
              return timeB - timeA;
            });
            lastCommentStr = sortedComments[0]?.text || '-';
          }
        }
        
        const diaryText = (lastCommentStr !== '-') ? lastCommentStr : (demand.observations || '-');

        let oldestUnfinishedTaskStr = '-';
        if (proj) {
          const projectTasks = tasks.filter(t => t.projectId === proj.id);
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

        const prioridadeStr = proj
          ? (proj.priority.charAt(0).toUpperCase() + proj.priority.slice(1))
          : '-';

        return {
          compradorStr,
          modalidadeStr,
          diaryText,
          oldestUnfinishedTaskStr,
          prioridadeStr
        };
      };

      const projList = associatedProjects.length > 0 ? associatedProjects : [null];
      const purchList = purchasesList.length > 0 ? purchasesList : [null];

      projList.forEach((proj, pIdx) => {
        const pDetails = getProjectDetails(proj);
        purchList.forEach((purchase, cIdx) => {
          const formattedDemanda = demand.id.replace(/_/g, '/');
          const compraStr = purchase 
            ? `${purchase}${demand.supplyNotificationDate ? ` (Notif: ${formatDateTimeSP(demand.supplyNotificationDate, 'DD/MM/YYYY')})` : ''}`
            : '-';
          const rowKey = `${demand.id}_p${proj ? proj.id : 'none'}_c${purchase ? purchase.replace(/\//g, '_') : 'none'}_${pIdx}_${cIdx}`;

          rows.push({
            key: rowKey,
            demanda: formattedDemanda,
            compra: compraStr,
            modalidade: pDetails.modalidadeStr,
            sei: demand.seiProcessUrl || '-',
            objeto: demand.purpose || '-',
            demandante: demand.requester || '-',
            comprador: pDetails.compradorStr,
            diario: pDetails.diaryText,
            atividadeAtual: pDetails.oldestUnfinishedTaskStr,
            prioridade: pDetails.prioridadeStr,
            project: proj || undefined,
            liveDemand: demand
          });
        });
      });
    });

    return rows;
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

      // Situacao filter check
      const matchesStatus = statusFilter.length === 0 || statusFilter.some(s => row.liveDemand.status?.toLowerCase() === s.toLowerCase());

      // Purchases filter check
      let matchesPurchases = true;
      if (purchasesFilter === 'has_purchases') {
        matchesPurchases = !!(row.liveDemand.purchases && row.liveDemand.purchases.length > 0);
      } else if (purchasesFilter === 'no_purchases') {
        matchesPurchases = !(row.liveDemand.purchases && row.liveDemand.purchases.length > 0);
      }

      // Changed To Buying filter check
      let matchesChanged = true;
      if (onlyChangedToBuying) {
        matchesChanged = row.liveDemand.status === 'Para compras' && 
                         row.liveDemand.previousStatus !== 'Para compras' && 
                         syncMeta && row.liveDemand.lastSyncId === syncMeta.lastSyncId;
      }

      // Exclusive Show Archived filter
      let matchesArchived = true;
      if (showArchived) {
        matchesArchived = !!row.liveDemand.archived;
      } else {
        matchesArchived = !row.liveDemand.archived;
      }

      return matchesSearch && matchesDemandante && matchesPrioridade && matchesAssociation && matchesStatus && matchesPurchases && matchesChanged && matchesArchived;
    });
  }, [consolidatedData, searchTerm, demandanteFilter, prioridadeFilter, associationFilter, statusFilter, purchasesFilter, onlyChangedToBuying, showArchived, syncMeta]);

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
          {syncMeta && (
            <Group gap={4} mt={4}>
              <IconClock size={12} color="gray" />
              <Text size="xs" c="dimmed">
                Última sincronização de planilhas: {formatDateTimeSP(syncMeta.lastSyncTime, 'DD/MM/YYYY HH:mm:ss')}
              </Text>
            </Group>
          )}
        </Box>
        <Group gap="xs">
          <Badge size="lg" color="blue" radius={0} variant="light">
            {filteredRows.length} de {consolidatedData.length} Linhas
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

      {/* Row of Additional Filters below */}
      <Group gap="sm" align="center" mb="md" wrap="wrap">
        <Menu closeOnItemClick={false} shadow="md" width={250}>
          <Menu.Target>
            <Button 
              variant="default" 
              radius={0} 
              size="xs"
              style={{ width: 220, justifyContent: 'space-between' }}
              rightSection={<IconFilter size={14} style={{ opacity: 0.5 }} />}
            >
              <Group gap="xs" wrap="nowrap">
                <Text size="xs" truncate>
                  {statusFilter.length === 0 ? 'Todas as Situações' : 
                   statusFilter.length === 1 ? `Situação: ${statusFilter[0]}` :
                   `${statusFilter.length} situações`}
                </Text>
              </Group>
            </Button>
          </Menu.Target>
          <Menu.Dropdown p="xs">
            <Text size="xs" fw={700} mb="xs" c="dimmed">FILTRAR SITUAÇÃO</Text>
            <Checkbox.Group value={statusFilter} onChange={setStatusFilter}>
              <Stack gap="xs">
                <Checkbox value="Para compras" label="PARA COMPRAS" radius={0} size="xs" />
                <Checkbox value="Em análise" label="EM ANÁLISE" radius={0} size="xs" />
                <Checkbox value="Em elaboração" label="EM ELABORAÇÃO" radius={0} size="xs" />
                <Checkbox value="Cancelada" label="CANCELADA" radius={0} size="xs" />
                <Checkbox value="Analisada" label="ANALISADA" radius={0} size="xs" />
                <Checkbox value="Finalizada" label="FINALIZADA" radius={0} size="xs" />
              </Stack>
            </Checkbox.Group>
            {statusFilter.length > 0 && (
              <>
                <Divider my="xs" />
                <Button variant="subtle" size="compact-xs" fullWidth onClick={() => setStatusFilter([])} radius={0}>
                  Limpar Filtros
                </Button>
              </>
            )}
          </Menu.Dropdown>
        </Menu>

        <Box style={{ display: 'flex', alignItems: 'center', height: 30 }}>
          <SegmentedControl
            value={purchasesFilter}
            onChange={setPurchasesFilter}
            data={[
              { label: 'Todas Compras', value: 'all' },
              { label: 'C/ Compras', value: 'has_purchases' },
              { label: 'S/ Compras', value: 'no_purchases' },
            ]}
            radius={0}
            size="xs"
          />
        </Box>

        <Box style={{ display: 'flex', alignItems: 'center', height: 30, marginLeft: 8 }}>
          <Switch
            label="MUDOU P/ COMPRAS"
            checked={onlyChangedToBuying}
            onChange={(event) => setOnlyChangedToBuying(event.currentTarget.checked)}
            radius={0}
            size="xs"
            color="orange"
            styles={{ label: { fontSize: '11px', fontWeight: 700 } }}
          />
        </Box>

        <Box style={{ display: 'flex', alignItems: 'center', height: 30, marginLeft: 8 }}>
          <Switch
            label="EXIBIR APENAS ARQUIVADAS"
            checked={showArchived}
            onChange={(event) => setShowArchived(event.currentTarget.checked)}
            radius={0}
            size="xs"
            color="indigo"
            styles={{ label: { fontSize: '11px', fontWeight: 700 } }}
          />
        </Box>

        <Menu closeOnItemClick={false} shadow="md" width={220}>
          <Menu.Target>
            <Button 
              variant="default" 
              radius={0} 
              size="xs"
              style={{ width: 170, justifyContent: 'space-between' }}
              rightSection={<IconColumns size={14} style={{ opacity: 0.5 }} />}
            >
              <Group gap="xs" wrap="nowrap">
                <Text size="xs" truncate>
                  {visibleColumns.length === ALL_COLUMNS.length ? 'Todas as Colunas' : 
                   visibleColumns.length === 0 ? 'Nenhuma Coluna' :
                   `${visibleColumns.length} de ${ALL_COLUMNS.length} colunas`}
                </Text>
              </Group>
            </Button>
          </Menu.Target>
          <Menu.Dropdown p="xs">
            <Text size="xs" fw={700} mb="xs" c="dimmed">COLUNAS EXIBIDAS</Text>
            <Checkbox.Group value={visibleColumns} onChange={setVisibleColumns}>
              <Stack gap="xs">
                {ALL_COLUMNS.map(col => (
                  <Checkbox key={col.value} value={col.value} label={col.label} radius={0} size="xs" />
                ))}
              </Stack>
            </Checkbox.Group>
            <Divider my="xs" />
            <Group justify="space-between">
              <Button 
                variant="subtle" 
                size="compact-xs" 
                radius={0}
                onClick={() => setVisibleColumns(ALL_COLUMNS.map(col => col.value))}
              >
                Todas
              </Button>
              <Button 
                variant="subtle" 
                size="compact-xs" 
                color="red" 
                radius={0}
                onClick={() => setVisibleColumns(['demanda'])}
              >
                Limpar
              </Button>
            </Group>
          </Menu.Dropdown>
        </Menu>
      </Group>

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
            style={{ minWidth: tableMinWidth, tableLayout: 'fixed' }}
          >
            <Table.Thead style={{ position: 'sticky', top: 0, zIndex: 10, background: 'var(--mantine-color-body)' }}>
              <Table.Tr>
                {visibleColumns.includes('demanda') && <Table.Th style={{ width: 120, position: 'sticky', left: 0, zIndex: 12, background: 'var(--mantine-color-body)', boxShadow: '2px 0 5px -2px rgba(0,0,0,0.15)' }}>Demanda</Table.Th>}
                {visibleColumns.includes('compra') && <Table.Th style={{ width: 120 }}>Compra</Table.Th>}
                {visibleColumns.includes('modalidade') && <Table.Th style={{ width: 140 }}>Modalidade</Table.Th>}
                {visibleColumns.includes('sei') && <Table.Th style={{ width: 180 }}>Processo SEI</Table.Th>}
                {visibleColumns.includes('objeto') && <Table.Th style={{ width: 220 }}>Objeto</Table.Th>}
                {visibleColumns.includes('demandante') && <Table.Th style={{ width: 140 }}>Demandante</Table.Th>}
                {visibleColumns.includes('comprador') && <Table.Th style={{ width: 140 }}>Comprador</Table.Th>}
                {visibleColumns.includes('diario') && <Table.Th style={{ width: 320 }}>Diário/Histórico</Table.Th>}
                {visibleColumns.includes('atividadeAtual') && <Table.Th style={{ width: 220 }}>Atividade Atual</Table.Th>}
                {visibleColumns.includes('prioridade') && <Table.Th style={{ width: 110 }}>Prioridade</Table.Th>}
                {visibleColumns.includes('projeto') && <Table.Th style={{ width: 180 }}>Projeto Associado</Table.Th>}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.length === 0 ? (
                <Table.Tr>
                  <Table.Td colSpan={visibleColumns.length}>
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
                      {visibleColumns.includes('demanda') && (
                        <Table.Td style={{ position: 'sticky', left: 0, zIndex: 5, background: 'var(--mantine-color-body)', boxShadow: '2px 0 5px -2px rgba(0,0,0,0.15)' }}>
                          <Group gap={4} wrap="nowrap">
                            {hasProject && <IconFolder size={12} color="#228be6" />}
                            <Text size="xs" fw={hasProject ? 700 : 500} c={hasProject ? 'blue' : 'inherit'}>
                              {row.demanda || '-'}
                            </Text>
                          </Group>
                        </Table.Td>
                      )}

                      {/* Compra */}
                      {visibleColumns.includes('compra') && (
                        <Table.Td>
                          <TruncatedCell text={row.compra} maxWidth={110} />
                        </Table.Td>
                      )}

                      {/* Modalidade */}
                      {visibleColumns.includes('modalidade') && (
                        <Table.Td>
                          <TruncatedCell text={row.modalidade} maxWidth={130} />
                        </Table.Td>
                      )}

                      {/* Processo SEI */}
                      {visibleColumns.includes('sei') && (
                        <Table.Td>
                          <TruncatedCell text={row.sei} maxWidth={170} />
                        </Table.Td>
                      )}

                      {/* Objeto */}
                      {visibleColumns.includes('objeto') && (
                        <Table.Td>
                          <TruncatedCell text={row.objeto} maxWidth={200} />
                        </Table.Td>
                      )}

                      {/* Demandante */}
                      {visibleColumns.includes('demandante') && (
                        <Table.Td>
                          <TruncatedCell text={row.demandante} maxWidth={130} />
                        </Table.Td>
                      )}

                      {/* Comprador */}
                      {visibleColumns.includes('comprador') && (
                        <Table.Td>
                          <TruncatedCell text={row.comprador} maxWidth={130} />
                        </Table.Td>
                      )}

                      {/* Diário/Histórico */}
                      {visibleColumns.includes('diario') && (
                        <Table.Td>
                          <TruncatedCell text={row.diario} maxWidth={300} />
                        </Table.Td>
                      )}

                      {/* Atividade Atual */}
                      {visibleColumns.includes('atividadeAtual') && (
                        <Table.Td>
                          <TruncatedCell text={row.atividadeAtual} maxWidth={200} />
                        </Table.Td>
                      )}

                      {/* Prioridade */}
                      {visibleColumns.includes('prioridade') && (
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
                      )}

                      {/* Associated Project Button */}
                      {visibleColumns.includes('projeto') && (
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
                      )}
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
