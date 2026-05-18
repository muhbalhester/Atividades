import { useState, useEffect } from 'react';
import { 
  Paper, 
  Text, 
  Button, 
  Group, 
  Stack, 
  Divider, 
  ScrollArea, 
  ActionIcon, 
  Title,
  TextInput,
  Badge,
  FileButton,
  Loader,
  Alert,
  Box,
  Center,
  Tooltip,
  Switch,
  Checkbox,
  Menu,
  Modal
} from '@mantine/core';
import { IconUpload, IconSearch, IconAlertCircle, IconCheck, IconTrash, IconClipboardList, IconPointFilled, IconClock, IconFilter } from '@tabler/icons-react';
import Papa from 'papaparse';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, onSnapshot, query, orderBy, doc, Timestamp, deleteDoc, writeBatch, setDoc } from 'firebase/firestore';
import { Demand } from '../types';
import dayjs from 'dayjs';

interface SyncMetadata {
  lastSyncTime: Timestamp;
  lastSyncId: string;
}

interface DemandManagerProps {
  onNavigateToProject?: (projectId: string) => void;
}

export default function DemandManager({ onNavigateToProject }: DemandManagerProps) {
  const [demands, setDemands] = useState<Demand[]>([]);
  const [syncMeta, setSyncMeta] = useState<SyncMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string[]>(['Para compras']);
  const [onlyChangedToBuying, setOnlyChangedToBuying] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [deleteModalOpened, setDeleteModalOpened] = useState(false);
  const [demandToDelete, setDemandToDelete] = useState<Demand | null>(null);
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  useEffect(() => {
    const qDemands = query(collection(db, 'demands'), orderBy('registrationDate', 'desc'));
    const unsubscribeDemands = onSnapshot(qDemands, (snapshot) => {
      setDemands(snapshot.docs.map(doc => ({ ...doc.data() } as Demand)));
      setLoading(false);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'demands'));

    const unsubscribeMeta = onSnapshot(doc(db, 'metadata', 'demandsSync'), (snapshot) => {
      if (snapshot.exists()) {
        setSyncMeta(snapshot.data() as SyncMetadata);
      }
    });

    return () => {
      unsubscribeDemands();
      unsubscribeMeta();
    };
  }, []);

  const handleDeleteAllDemands = async () => {
    setDeleteModalOpened(false);
    setUploading(true);
    setMessage(null);
    try {
      let batch = writeBatch(db);
      let count = 0;

      for (const demand of demands) {
        const safeId = demand.id.replace(/\//g, '_');
        const demandRef = doc(db, 'demands', safeId);
        batch.delete(demandRef);
        count++;

        if (count % 450 === 0) {
          await batch.commit();
          batch = writeBatch(db);
        }
      }

      await batch.commit();
      
      // Also clear sync metadata 
      await setDoc(doc(db, 'metadata', 'demandsSync'), {
        lastSyncTime: Timestamp.now(),
        lastSyncId: 'cleared'
      });

      setMessage({ type: 'success', text: `${count} demandas foram excluídas com sucesso.` });
    } catch (error: any) {
      console.error("Erro ao excluir demandas:", error);
      setMessage({ type: 'error', text: `Erro ao excluir demandas: ${error.message}` });
    } finally {
      setUploading(false);
      setIsDeletingAll(false);
    }
  };

  const handleDeleteSingleDemand = async () => {
    if (!demandToDelete) return;
    try {
      const safeId = demandToDelete.id.replace(/\//g, '_');
      await deleteDoc(doc(db, 'demands', safeId));
      setDemandToDelete(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `demands/${demandToDelete.id}`);
    }
  };

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setMessage(null);

    const syncId = `sync_${Date.now()}`;
    const syncTime = Timestamp.now();

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      delimiter: ";",
      complete: async (results) => {
        try {
          let batch = writeBatch(db);
          let count = 0;
          let newCount = 0;
          let updatedCount = 0;

          // Create index of existing demands for faster lookup
          const existingDemandsMap = new Map<string, Demand>();
          demands.forEach(d => existingDemandsMap.set(d.id, d));

          for (const row of results.data as any[]) {
            const rawId = String(row['Demanda'] || '').trim();
            if (!rawId) continue;
            const safeId = rawId.replace(/\//g, '_');

            const parseDate = (dateStr: string) => {
              if (!dateStr || dateStr === '-') return null;
              const parsed = dayjs(dateStr, 'DD/MM/YYYY HH:mm');
              return parsed.isValid() ? Timestamp.fromDate(parsed.toDate()) : null;
            };

            const existingDemand = existingDemandsMap.get(safeId);
            const currentStatus = String(row['Situação'] || '').trim();
            
            const isNew = !existingDemand;
            
            const demandData: Demand = {
              id: safeId,
              contrFutPNCP: row['Contr.Fut PNCP'] || null,
              unit: row['Unid.Desp.'] || null,
              managerCenter: row['Centro Gerencial'] || null,
              requester: String(row['Requisitante'] || '').trim() || 'Desconhecido',
              type: row['Tipo'] || null,
              purpose: String(row['Finalidade'] || '').trim() || 'Não informada',
              registrationDate: parseDate(row['Data Cadastro']) || existingDemand?.registrationDate || Timestamp.now(),
              forwardDate: parseDate(row['Data Encam.']) || null,
              status: currentStatus,
              previousStatus: existingDemand?.status || null,
              lastUpdateType: isNew ? 'new' : 'updated',
              lastSyncId: syncId,
              returned: row['Devolvido'] || null,
              etp: row['ETP'] || null,
              arp: row['ARP'] || null,
              trp: row['TRP'] || null,
              createdAt: existingDemand?.createdAt || Timestamp.now(),
              updatedAt: syncTime
            };

            if (existingDemand?.projectId) {
              demandData.projectId = existingDemand.projectId;
            }

            // Check if anything actually changed before updating
            if (existingDemand) {
              const compareTimestamps = (t1: any, t2: any) => {
                if (!t1 && !t2) return true;
                if (!t1 || !t2) return false;
                // Handle both Timestamp objects and plain objects from Firestore
                const s1 = t1?.seconds;
                const s2 = t2?.seconds;
                return s1 === s2;
              };

              const hasChanges = 
                demandData.contrFutPNCP !== existingDemand.contrFutPNCP ||
                demandData.unit !== existingDemand.unit ||
                demandData.managerCenter !== existingDemand.managerCenter ||
                demandData.requester !== existingDemand.requester ||
                demandData.type !== existingDemand.type ||
                demandData.purpose !== existingDemand.purpose ||
                demandData.status !== existingDemand.status ||
                demandData.returned !== existingDemand.returned ||
                demandData.etp !== existingDemand.etp ||
                demandData.arp !== existingDemand.arp ||
                demandData.trp !== existingDemand.trp ||
                !compareTimestamps(demandData.registrationDate, existingDemand.registrationDate) ||
                !compareTimestamps(demandData.forwardDate, existingDemand.forwardDate);

              if (!hasChanges) {
                continue;
              }
            }

            const demandRef = doc(db, 'demands', safeId);
            batch.set(demandRef, demandData);
            count++;
            if (isNew) newCount++;
            else updatedCount++;

            if (count % 450 === 0) {
              await batch.commit();
              batch = writeBatch(db);
            }
          }

          // Update sync metadata
          const metaRef = doc(db, 'metadata', 'demandsSync');
          batch.set(metaRef, {
            lastSyncTime: syncTime,
            lastSyncId: syncId
          });

          await batch.commit();
          setMessage({ 
            type: 'success', 
            text: `${count} demandas processadas (${newCount} novas, ${updatedCount} atualizadas).` 
          });
        } catch (error: any) {
          console.error("Erro ao processar CSV:", error);
          setMessage({ type: 'error', text: `Erro ao processar planilha: ${error.message}` });
        } finally {
          setUploading(false);
        }
      },
      error: (error) => {
        setMessage({ type: 'error', text: `Erro na leitura do arquivo CSV: ${error.message}` });
        setUploading(false);
      }
    });
  };

  const filteredDemands = demands.filter(d => {
    const matchesSearch = 
      d.id.toLowerCase().includes(search.toLowerCase()) ||
      d.requester.toLowerCase().includes(search.toLowerCase()) ||
      d.purpose.toLowerCase().includes(search.toLowerCase());
    
    const matchesStatus = statusFilter.length === 0 || statusFilter.some(s => d.status.toLowerCase() === s.toLowerCase());
    
    let matchesChanged = true;
    if (onlyChangedToBuying) {
      matchesChanged = d.status === 'Para compras' && 
                       d.previousStatus !== 'Para compras' && 
                       syncMeta && d.lastSyncId === syncMeta.lastSyncId;
    }

    return matchesSearch && matchesStatus && matchesChanged;
  });

  return (
    <Stack gap="md" style={{ height: '100%', overflow: 'hidden' }}>
      <Group justify="space-between" align="center">
        <Stack gap={0}>
          <Group gap="sm">
            <IconClipboardList size={28} color="#228be6" />
            <Title order={2}>Gestor de Demandas</Title>
          </Group>
          {syncMeta && (
            <Group gap={4} mt={4}>
              <IconClock size={14} color="gray" />
              <Text size="xs" c="dimmed">
                Última atualização: {dayjs(syncMeta.lastSyncTime.toDate()).format('DD/MM/YYYY HH:mm:ss')}
              </Text>
            </Group>
          )}
        </Stack>
        <Group>
          <Button 
            variant="subtle" 
            color="red" 
            leftSection={<IconTrash size={18} />} 
            onClick={() => {
              setIsDeletingAll(true);
              setDeleteModalOpened(true);
            }}
            radius={0}
            disabled={demands.length === 0 || uploading}
          >
            Apagar Tudo
          </Button>
          <FileButton onChange={handleUpload} accept=".csv">
            {(props) => (
              <Button {...props} leftSection={<IconUpload size={18} />} loading={uploading} radius={0}>
                Sincronizar Planilha
              </Button>
            )}
          </FileButton>
        </Group>
      </Group>

      {message && (
        <Alert 
          color={message.type === 'success' ? 'green' : 'red'} 
          title={message.type === 'success' ? 'Sucesso' : 'Erro'} 
          icon={message.type === 'success' ? <IconCheck size={18} /> : <IconAlertCircle size={18} />}
          withCloseButton
          onClose={() => setMessage(null)}
          radius={0}
        >
          {message.text}
        </Alert>
      )}

      <Group gap="sm" align="flex-end">
        <TextInput
          placeholder="Buscar por número, requisitante ou finalidade..."
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
          radius={0}
          style={{ flex: 1 }}
        />
        <Menu closeOnItemClick={false} shadow="md" width={250}>
          <Menu.Target>
            <Button 
              variant="default" 
              radius={0} 
              style={{ width: 250, justifyContent: 'space-between' }}
              rightSection={<IconSearch size={14} style={{ opacity: 0.5 }} />}
            >
              <Group gap="xs" wrap="nowrap">
                <Text size="sm" truncate>
                  {statusFilter.length === 0 ? 'Todas as Situações' : 
                   statusFilter.length === 1 ? `Situação: ${statusFilter[0]}` :
                   `${statusFilter.length} situações selecionadas`}
                </Text>
              </Group>
            </Button>
          </Menu.Target>
          <Menu.Dropdown p="xs">
            <Text size="xs" fw={700} mb="xs" c="dimmed">FILTRAR SITUAÇÃO</Text>
            <Checkbox.Group value={statusFilter} onChange={setStatusFilter}>
              <Stack gap="xs">
                <Checkbox value="Para compras" label="PARA COMPRAS" radius={0} size="sm" />
                <Checkbox value="Em análise" label="EM ANÁLISE" radius={0} size="sm" />
                <Checkbox value="Em elaboração" label="EM ELABORAÇÃO" radius={0} size="sm" />
                <Checkbox value="Cancelada" label="CANCELADA" radius={0} size="sm" />
                <Checkbox value="Analisada" label="ANALISADA" radius={0} size="sm" />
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
        <Box style={{ display: 'flex', alignItems: 'center', alignSelf: 'center', height: 36 }}>
          <Switch
            label="MUDOU P/ COMPRAS"
            checked={onlyChangedToBuying}
            onChange={(event) => setOnlyChangedToBuying(event.currentTarget.checked)}
            radius={0}
            size="sm"
            color="orange"
            styles={{ label: { fontSize: '11px', fontWeight: 700 } }}
          />
        </Box>
      </Group>

      <Paper withBorder radius={0} style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <ScrollArea h="100%">
          {loading ? (
            <Center p="xl"><Loader /></Center>
          ) : filteredDemands.length === 0 ? (
            <Center p="xl"><Text c="dimmed">Nenhuma demanda encontrada.</Text></Center>
          ) : (
            <Stack gap={0} p={0}>
              {filteredDemands.map((demand, index) => {
                const isNewInSync = syncMeta && demand.lastSyncId === syncMeta.lastSyncId && demand.lastUpdateType === 'new';
                const isUpdatedInSync = syncMeta && demand.lastSyncId === syncMeta.lastSyncId && demand.lastUpdateType === 'updated';
                const statusChangedToBuying = demand.status === 'Para compras' && 
                                              demand.previousStatus !== 'Para compras' && 
                                              syncMeta && demand.lastSyncId === syncMeta.lastSyncId;

                return (
                  <Box 
                    key={demand.id} 
                    p="sm" 
                    style={{ 
                      borderBottom: index < filteredDemands.length - 1 ? '1px solid var(--mantine-color-default-border)' : 'none',
                      backgroundColor: isNewInSync ? 'rgba(64, 192, 87, 0.05)' : isUpdatedInSync ? 'rgba(34, 139, 230, 0.05)' : index % 2 === 0 ? 'transparent' : 'rgba(0,0,0,0.02)'
                    }}
                  >
                    <Group justify="space-between" align="flex-start" wrap="nowrap">
                      <Stack gap={4} style={{ flex: 1 }}>
                        <Group gap="xs">
                          <Text fw={700} size="sm" c="blue">#{demand.id}</Text>
                          <Divider orientation="vertical" />
                          <Text fw={600} size="sm">{demand.requester}</Text>
                          <Badge size="xs" variant="filled" color="gray" radius={0}>{demand.status}</Badge>
                          
                          {isNewInSync && (
                            <Badge size="xs" variant="outline" color="green" radius={0}>NOVO</Badge>
                          )}
                          {isUpdatedInSync && (
                            <Badge size="xs" variant="outline" color="blue" radius={0}>ATUALIZADO</Badge>
                          )}
                          {statusChangedToBuying && (
                            <Tooltip label={`Anterior: ${demand.previousStatus}`}>
                              <Badge size="xs" variant="filled" color="orange" radius={0} leftSection={<IconAlertCircle size={10} />}>
                                ⚠️ MUDOU P/ COMPRAS
                              </Badge>
                            </Tooltip>
                          )}
                          {demand.projectId && (
                            <Badge 
                              size="xs" 
                              variant="filled" 
                              color="blue" 
                              radius={0} 
                              style={{ cursor: 'pointer' }}
                              onClick={() => onNavigateToProject?.(demand.projectId!)}
                            >
                              IR AO PROJETO
                            </Badge>
                          )}
                        </Group>
                        
                        <Group gap="xs" justify="space-between" wrap="nowrap">
                          <Text size="sm" c="dimmed" lineClamp={2} style={{ flex: 1 }}>
                            {demand.purpose}
                          </Text>
                          <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                            {dayjs(demand.registrationDate instanceof Timestamp ? demand.registrationDate.toDate() : demand.registrationDate).format('DD/MM/YYYY')}
                          </Text>
                        </Group>
                      </Stack>
                      
                      <ActionIcon 
                        variant="subtle" 
                        color="red" 
                        radius={0}
                        onClick={() => {
                          setIsDeletingAll(false);
                          setDemandToDelete(demand);
                          setDeleteModalOpened(true);
                        }}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Group>
                  </Box>
                );
              })}
            </Stack>
          )}
        </ScrollArea>
      </Paper>

      <Modal 
        opened={deleteModalOpened} 
        onClose={() => {
          setDeleteModalOpened(false);
          setDemandToDelete(null);
        }} 
        title="Confirmar Exclusão"
        radius={0}
        centered
      >
        <Stack>
          <Text size="sm">
            {isDeletingAll 
              ? `TEM CERTEZA? Isso excluirá permanentemente TODAS as ${demands.length} demandas do banco de dados.` 
              : `Deseja realmente excluir a demanda #${demandToDelete?.id}?`}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleteModalOpened(false)} radius={0}>
              Cancelar
            </Button>
            <Button 
              color="red" 
              onClick={isDeletingAll ? handleDeleteAllDemands : handleDeleteSingleDemand} 
              radius={0}
            >
              Excluir
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
