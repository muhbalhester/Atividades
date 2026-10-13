import { useState, useEffect, useMemo } from 'react';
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
  Modal,
  SegmentedControl,
  Textarea,
  Popover,
  Select
} from '@mantine/core';
import { IconUpload, IconSearch, IconAlertCircle, IconCheck, IconTrash, IconClipboardList, IconPointFilled, IconClock, IconFilter, IconEdit, IconDeviceFloppy, IconX, IconChevronDown, IconChevronUp, IconNotes, IconExternalLink, IconArchive, IconArchiveOff, IconHelpCircle, IconFolderPlus, IconFolder, IconLink } from '@tabler/icons-react';
import Papa from 'papaparse';
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';
import { collection, onSnapshot, query, orderBy, doc, Timestamp, deleteDoc, writeBatch, setDoc, updateDoc } from 'firebase/firestore';
import { Demand, Priority, Project } from '../types';
import { dayjs, getNowTimestampSP, parseCSVDateSP, formatDateTimeSP } from '../utils';

interface SyncMetadata {
  lastSyncTime: Timestamp;
  lastSyncId: string;
}

interface DemandManagerProps {
  onNavigateToProject?: (projectId: string) => void;
  projects?: Project[];
  onAssociateDemandToProject?: (demandId: string, projectId: string) => Promise<void>;
  onCreateProjectWithDemand?: (demandId: string) => void;
}

export default function DemandManager({ 
  onNavigateToProject,
  projects = [],
  onAssociateDemandToProject,
  onCreateProjectWithDemand
}: DemandManagerProps) {
  const env = useDbEnv();
  const [demands, setDemands] = useState<Demand[]>([]);
  const [syncMeta, setSyncMeta] = useState<SyncMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState(() => {
    return localStorage.getItem('demand_manager_search') || '';
  });
  const [statusFilter, setStatusFilter] = useState<string[]>(() => {
    const saved = localStorage.getItem('demand_manager_statusFilter');
    return saved ? JSON.parse(saved) : ['Para compras'];
  });
  const [typeFilter, setTypeFilter] = useState<string[]>(() => {
    const saved = localStorage.getItem('demand_manager_typeFilter');
    return saved ? JSON.parse(saved) : ['Compra'];
  });
  const [priorityFilter, setPriorityFilter] = useState<string[]>(() => {
    const saved = localStorage.getItem('demand_manager_priorityFilter');
    return saved ? JSON.parse(saved) : [];
  });
  const [sortBy, setSortBy] = useState<string>(() => {
    return localStorage.getItem('demand_manager_sortBy') || 'date_desc';
  });
  const [projectAssociationFilter, setProjectAssociationFilter] = useState<string>(() => {
    return localStorage.getItem('demand_manager_projectAssociationFilter') || 'all';
  });
  const [purchasesFilter, setPurchasesFilter] = useState<string>(() => {
    return localStorage.getItem('demand_manager_purchasesFilter') || 'all';
  });
  const [onlyChangedToBuying, setOnlyChangedToBuying] = useState<boolean>(() => {
    return localStorage.getItem('demand_manager_onlyChangedToBuying') === 'true';
  });
  const [showArchived, setShowArchived] = useState<boolean>(() => {
    return localStorage.getItem('demand_manager_showArchived') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('demand_manager_search', search);
  }, [search]);

  useEffect(() => {
    localStorage.setItem('demand_manager_statusFilter', JSON.stringify(statusFilter));
  }, [statusFilter]);

  useEffect(() => {
    localStorage.setItem('demand_manager_typeFilter', JSON.stringify(typeFilter));
  }, [typeFilter]);

  useEffect(() => {
    localStorage.setItem('demand_manager_priorityFilter', JSON.stringify(priorityFilter));
  }, [priorityFilter]);

  useEffect(() => {
    localStorage.setItem('demand_manager_sortBy', sortBy);
  }, [sortBy]);

  useEffect(() => {
    localStorage.setItem('demand_manager_projectAssociationFilter', projectAssociationFilter);
  }, [projectAssociationFilter]);

  useEffect(() => {
    localStorage.setItem('demand_manager_purchasesFilter', purchasesFilter);
  }, [purchasesFilter]);

  useEffect(() => {
    localStorage.setItem('demand_manager_onlyChangedToBuying', String(onlyChangedToBuying));
  }, [onlyChangedToBuying]);

  useEffect(() => {
    localStorage.setItem('demand_manager_showArchived', String(showArchived));
  }, [showArchived]);

  const handleResetFilters = () => {
    setSearch('');
    setStatusFilter(['Para compras']);
    setTypeFilter(['Compra']);
    setPriorityFilter([]);
    setSortBy('date_desc');
    setProjectAssociationFilter('all');
    setPurchasesFilter('all');
    setOnlyChangedToBuying(false);
    setShowArchived(false);
  };
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [deleteModalOpened, setDeleteModalOpened] = useState(false);
  const [demandToDelete, setDemandToDelete] = useState<Demand | null>(null);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [expandedDemandId, setExpandedDemandId] = useState<string | null>(null);
  const [editingDemandId, setEditingDemandId] = useState<string | null>(null);
  const [observationDraft, setObservationDraft] = useState('');
  const [editingDriveId, setEditingDriveId] = useState<string | null>(null);
  const [driveDraft, setDriveDraft] = useState('');
  const [editingSeiId, setEditingSeiId] = useState<string | null>(null);
  const [seiDraft, setSeiDraft] = useState('');
  const [associateModalOpened, setAssociateModalOpened] = useState(false);
  const [selectedDemandForAssociation, setSelectedDemandForAssociation] = useState<Demand | null>(null);
  const [selectedProjectIdForAssociation, setSelectedProjectIdForAssociation] = useState<string | null>(null);

  const availableTypes = useMemo(() => {
    const typesSet = new Set<string>();
    typesSet.add('Compra');
    typesSet.add('Serviço');
    demands.forEach(d => {
      if (d.type) {
        typesSet.add(d.type);
      }
    });
    return Array.from(typesSet);
  }, [demands]);

  useEffect(() => {
    const qDemands = query(collection(db, getColName('demands')), orderBy('registrationDate', 'desc'));
    const unsubscribeDemands = onSnapshot(qDemands, (snapshot) => {
      setDemands(snapshot.docs.map(doc => ({ ...doc.data() } as Demand)));
      setLoading(false);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'demands'));

    const unsubscribeMeta = onSnapshot(doc(db, getColName('metadata'), 'demandsSync'), (snapshot) => {
      if (snapshot.exists()) {
        setSyncMeta(snapshot.data() as SyncMetadata);
      }
    });

    return () => {
      unsubscribeDemands();
      unsubscribeMeta();
    };
  }, [env]);

  const handleDeleteAllDemands = async () => {
    setDeleteModalOpened(false);
    setUploading(true);
    setMessage(null);
    try {
      let batch = writeBatch(db);
      let count = 0;

      for (const demand of demands) {
        const safeId = demand.id.replace(/\//g, '_');
        const demandRef = doc(db, getColName('demands'), safeId);
        batch.delete(demandRef);
        count++;

        if (count % 450 === 0) {
          await batch.commit();
          batch = writeBatch(db);
        }
      }

      await batch.commit();
      
      // Also clear sync metadata 
      await setDoc(doc(db, getColName('metadata'), 'demandsSync'), {
        lastSyncTime: getNowTimestampSP(),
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
      const isCurrentlyArchived = !!demandToDelete.archived;
      await updateDoc(doc(db, getColName('demands'), safeId), {
        archived: !isCurrentlyArchived,
        updatedAt: getNowTimestampSP()
      });
      setDemandToDelete(null);
      setDeleteModalOpened(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `demands/${demandToDelete.id}`);
    }
  };

  const handleSaveObservation = async (demandId: string) => {
    try {
      const safeId = demandId.replace(/\//g, '_');
      await updateDoc(doc(db, getColName('demands'), safeId), {
        observations: observationDraft,
        updatedAt: getNowTimestampSP()
      });
      setEditingDemandId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `demands/${demandId}`);
    }
  };

  const handleSaveDriveUrl = async (demandId: string) => {
    try {
      const safeId = demandId.replace(/\//g, '_');
      await updateDoc(doc(db, getColName('demands'), safeId), {
        googleDriveUrl: driveDraft || null,
        updatedAt: getNowTimestampSP()
      });
      setEditingDriveId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `demands/${demandId}`);
    }
  };

  const handleSaveSeiUrl = async (demandId: string) => {
    try {
      const safeId = demandId.replace(/\//g, '_');
      await updateDoc(doc(db, getColName('demands'), safeId), {
        seiProcessUrl: seiDraft || null,
        updatedAt: getNowTimestampSP()
      });
      setEditingSeiId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `demands/${demandId}`);
    }
  };

  const handleSavePriority = async (demandId: string, priority: Priority | null) => {
    try {
      const safeId = demandId.replace(/\//g, '_');
      await updateDoc(doc(db, getColName('demands'), safeId), {
        priority: priority || null,
        updatedAt: getNowTimestampSP()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `demands/${demandId}`);
    }
  };

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setMessage(null);

    const syncId = `sync_${Date.now()}`;
    const syncTime = getNowTimestampSP();

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      delimiter: ";",
      complete: async (results) => {
        try {
          let batch = writeBatch(db);
          let count = 0;
          let newCount = 0;
          let updatedActiveCount = 0;
          let updatedArchivedCount = 0;

          // Create index of existing demands for faster lookup
          const existingDemandsMap = new Map<string, Demand>();
          demands.forEach(d => existingDemandsMap.set(d.id, d));

          for (const row of results.data as any[]) {
            const rawId = String(row['Demanda'] || '').trim();
            if (!rawId) continue;
            const safeId = rawId.replace(/\//g, '_');

            const parseDate = (dateStr: string) => {
              return parseCSVDateSP(dateStr);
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
              registrationDate: parseDate(row['Data Cadastro']) || existingDemand?.registrationDate || getNowTimestampSP(),
              forwardDate: parseDate(row['Data Encam.']) || null,
              status: currentStatus,
              previousStatus: existingDemand?.status || null,
              lastUpdateType: isNew ? 'new' : 'updated',
              lastSyncId: syncId,
              returned: row['Devolvido'] || null,
              etp: row['ETP'] || null,
              arp: row['ARP'] || null,
              trp: row['TRP'] || null,
              observations: existingDemand?.observations || null,
              googleDriveUrl: existingDemand?.googleDriveUrl || null,
              seiProcessUrl: existingDemand?.seiProcessUrl || null,
              archived: existingDemand?.archived || null,
              createdAt: existingDemand?.createdAt || getNowTimestampSP(),
              updatedAt: syncTime
            };

            if (existingDemand?.projectId) {
              demandData.projectId = existingDemand.projectId;
            }
            if (existingDemand?.projectIds) {
              demandData.projectIds = existingDemand.projectIds;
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

            const demandRef = doc(db, getColName('demands'), safeId);
            batch.set(demandRef, demandData);
            count++;
            if (isNew) {
              newCount++;
            } else {
              if (existingDemand?.archived) {
                updatedArchivedCount++;
              } else {
                updatedActiveCount++;
              }
            }

            if (count % 450 === 0) {
              await batch.commit();
              batch = writeBatch(db);
            }
          }

          // Update sync metadata
          const metaRef = doc(db, getColName('metadata'), 'demandsSync');
          batch.set(metaRef, {
            lastSyncTime: syncTime,
            lastSyncId: syncId
          });

          await batch.commit();
          setMessage({ 
            type: 'success', 
            text: `${count} demandas processadas (${newCount} novas, ${updatedActiveCount} ativas atualizadas, ${updatedArchivedCount} arquivadas atualizadas).` 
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
  
  const handleSyncPurchases = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setMessage(null);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      delimiter: ";",
      complete: async (results) => {
        try {
          // Map to accumulate unique purchases for each demand (using safeId as the key)
          const demandPurchasesMap = new Map<string, Set<string>>();

          for (const row of results.data as any[]) {
            const rawId = String(row['Demanda'] || '').trim();
            if (!rawId) continue;
            const safeId = rawId.replace(/\//g, '_');

            if (!demandPurchasesMap.has(safeId)) {
              demandPurchasesMap.set(safeId, new Set<string>());
            }

            const purchase = String(row['Compra'] || '').trim();
            if (purchase && purchase !== '-' && purchase !== '""' && purchase !== "''") {
              const cleanPurchase = purchase.replace(/^['"]|['"]$/g, '').trim();
              if (cleanPurchase) {
                demandPurchasesMap.get(safeId)!.add(cleanPurchase);
              }
            }
          }

          // Gather list of matching existing demands
          const existingDemandsMap = new Map<string, Demand>();
          demands.forEach(d => existingDemandsMap.set(d.id, d));

          let batch = writeBatch(db);
          let count = 0;
          let activeCount = 0;
          let archivedCount = 0;

          for (const [safeId, purchaseSet] of Array.from(demandPurchasesMap.entries())) {
            // "Essa leitura não deve incluir demandas novas no aplicativo, nem deve atualizar outros dados das demandas já inclusas."
            const existingDemand = existingDemandsMap.get(safeId);
            if (existingDemand) {
              const purchasesList = Array.from(purchaseSet).sort();
              
              const demandRef = doc(db, getColName('demands'), safeId);
              batch.update(demandRef, {
                purchases: purchasesList,
                updatedAt: getNowTimestampSP()
              });
              count++;
              if (existingDemand.archived) {
                archivedCount++;
              } else {
                activeCount++;
              }

              if (count % 450 === 0) {
                await batch.commit();
                batch = writeBatch(db);
              }
            }
          }

          if (count > 0) {
            await batch.commit();
          }

          setMessage({ 
            type: 'success', 
            text: `Sincronização de compras concluída com sucesso! ${count} demandas foram atualizadas (sendo ${activeCount} ativas e ${archivedCount} arquivadas) com seus números de compra correspondentes.` 
          });
        } catch (error: any) {
          console.error("Erro ao sincronizar compras:", error);
          setMessage({ type: 'error', text: `Erro ao sincronizar compras: ${error.message}` });
        } finally {
          setUploading(false);
        }
      },
      error: (error) => {
        setMessage({ type: 'error', text: `Erro na leitura do arquivo CSV de compras: ${error.message}` });
        setUploading(false);
      }
    });
  };

  const handleSyncSupplyNotifications = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setMessage(null);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      delimiter: ";",
      complete: async (results) => {
        try {
          const getRowVal = (row: any, ...keys: string[]) => {
            const rowKeys = Object.keys(row);
            const normalizedKeys = keys.map(k => k.toLowerCase().replace(/[^a-z0-9_#]/g, ''));
            
            for (const rKey of rowKeys) {
              const normRKey = rKey.toLowerCase().replace(/[^a-z0-9_#]/g, '');
              if (normalizedKeys.includes(normRKey)) {
                return row[rKey];
              }
            }
            return '';
          };

          const formatNotifPurchase = (val: string) => {
            const clean = val.replace(/\D/g, '');
            if (clean.length === 12) {
              const year = clean.substring(0, 4);
              const numPart = clean.substring(4);
              const numVal = parseInt(numPart, 10);
              if (!isNaN(numVal)) {
                return `${numVal}/${year}`;
              }
            }
            return val;
          };

          const normalizePurchaseStr = (p: string) => {
            return p.replace(/[\s/]/g, '').toLowerCase();
          };

          let updateCount = 0;
          let batch = writeBatch(db);

          for (const row of results.data as any[]) {
            const rawNotifPurchase = String(
              getRowVal(row, 'Compra', 'Número da Compra', 'Número Compra', 'Nº Compra', 'Processo Compra')
            ).trim();

            if (!rawNotifPurchase) continue;

            const cleanNotifPurchase = rawNotifPurchase.replace(/^['"]|['"]$/g, '').trim();
            if (!cleanNotifPurchase) continue;

            const rawDate = String(
              getRowVal(row, 'Data Cadastro', 'Data Notificação', 'Data', 'Data da Notificação', 'Notificação')
            ).trim();

            const cleanDate = rawDate.replace(/^['"]|['"]$/g, '').trim();

            const formattedPurchase = formatNotifPurchase(cleanNotifPurchase);
            const normFormatted = normalizePurchaseStr(formattedPurchase);
            const normRaw = normalizePurchaseStr(cleanNotifPurchase);

            let notificationTimestamp = parseCSVDateSP(cleanDate, 'DD/MM/YYYY HH:mm') || parseCSVDateSP(cleanDate, 'DD/MM/YYYY');
            if (!notificationTimestamp && cleanDate) {
              const djs = dayjs(cleanDate);
              if (djs.isValid()) {
                notificationTimestamp = Timestamp.fromDate(djs.toDate());
              }
            }
            if (!notificationTimestamp) {
              notificationTimestamp = getNowTimestampSP();
            }

            const matchingDemands = demands.filter(d => {
              if (!d.purchases || d.purchases.length === 0) return false;
              return d.purchases.some(p => {
                const normP = normalizePurchaseStr(p);
                return normP === normFormatted || normP === normRaw;
              });
            });

            for (const d of matchingDemands) {
              const demandRef = doc(db, getColName('demands'), d.id);
              batch.update(demandRef, {
                status: 'Finalizada',
                previousStatus: d.status || null,
                finalized: true,
                supplyNotificationDate: notificationTimestamp,
                updatedAt: getNowTimestampSP()
              });
              updateCount++;

              if (updateCount % 450 === 0) {
                await batch.commit();
                batch = writeBatch(db);
              }
            }
          }

          if (updateCount > 0) {
            await batch.commit();
          }

          setMessage({
            type: 'success',
            text: `Sincronização de notificações concluída com sucesso! ${updateCount} demandas correspondentes foram atualizadas e marcadas como Finalizadas.`
          });
        } catch (error: any) {
          console.error("Erro ao sincronizar notificações de fornecimento:", error);
          setMessage({ type: 'error', text: `Erro ao sincronizar notificações: ${error.message}` });
        } finally {
          setUploading(false);
        }
      },
      error: (error) => {
        setMessage({ type: 'error', text: `Erro na leitura do arquivo CSV de notificações: ${error.message}` });
        setUploading(false);
      }
    });
  };

  const filteredDemands = demands.filter(d => {
    if (showArchived) {
      if (!d.archived) return false;
    } else {
      if (d.archived) return false;
    }

    const matchesSearch = 
      d.id.toLowerCase().includes(search.toLowerCase()) ||
      d.requester.toLowerCase().includes(search.toLowerCase()) ||
      d.purpose.toLowerCase().includes(search.toLowerCase());
    
    const matchesStatus = statusFilter.length === 0 || statusFilter.some(s => d.status.toLowerCase() === s.toLowerCase());
    
    const isProjectLinked = projects.some(p => 
      p.id === d.projectId || 
      (d.projectIds && d.projectIds.includes(p.id)) ||
      p.demandIds?.includes(d.id) ||
      p.demandIds?.includes(d.id.replace(/\//g, '_'))
    );
    let matchesProject = true;
    if (projectAssociationFilter === 'linked') {
      matchesProject = isProjectLinked;
    } else if (projectAssociationFilter === 'unlinked') {
      matchesProject = !isProjectLinked;
    }

    let matchesChanged = true;
    if (onlyChangedToBuying) {
      matchesChanged = d.status === 'Para compras' && 
                       d.previousStatus !== 'Para compras' && 
                       syncMeta && d.lastSyncId === syncMeta.lastSyncId;
    }

    let matchesPurchases = true;
    if (purchasesFilter === 'has_purchases') {
      matchesPurchases = !!(d.purchases && d.purchases.length > 0);
    } else if (purchasesFilter === 'no_purchases') {
      matchesPurchases = !(d.purchases && d.purchases.length > 0);
    }

    const matchesType = typeFilter.length === 0 || typeFilter.some(t => {
      const dType = d.type || '';
      return dType.toLowerCase() === t.toLowerCase();
    });

    const matchesPriority = priorityFilter.length === 0 || priorityFilter.some(p => {
      if (p === 'none') {
        return !d.priority;
      }
      return d.priority === p;
    });

    return matchesSearch && matchesStatus && matchesProject && matchesChanged && matchesPurchases && matchesType && matchesPriority;
  });

  const sortedDemands = useMemo(() => {
    return [...filteredDemands].sort((a, b) => {
      if (sortBy === 'date_desc') {
        const timeA = a.registrationDate?.toMillis() || 0;
        const timeB = b.registrationDate?.toMillis() || 0;
        return timeB - timeA;
      }
      if (sortBy === 'date_asc') {
        const timeA = a.registrationDate?.toMillis() || 0;
        const timeB = b.registrationDate?.toMillis() || 0;
        return timeA - timeB;
      }
      
      const priorityWeights: Record<string, number> = {
        'alta': 3,
        'média': 2,
        'baixa': 1,
      };

      const weightA = a.priority ? priorityWeights[a.priority] || 0 : 0;
      const weightB = b.priority ? priorityWeights[b.priority] || 0 : 0;

      if (sortBy === 'priority_desc') {
        if (weightB !== weightA) {
          return weightB - weightA;
        }
        const timeA = a.registrationDate?.toMillis() || 0;
        const timeB = b.registrationDate?.toMillis() || 0;
        return timeB - timeA;
      }
      if (sortBy === 'priority_asc') {
        if (weightA !== weightB) {
          return weightA - weightB;
        }
        const timeA = a.registrationDate?.toMillis() || 0;
        const timeB = b.registrationDate?.toMillis() || 0;
        return timeB - timeA;
      }

      return 0;
    });
  }, [filteredDemands, sortBy]);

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
                Última atualização: {formatDateTimeSP(syncMeta.lastSyncTime, 'DD/MM/YYYY HH:mm:ss')}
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
                Sincronizar Demandas
              </Button>
            )}
          </FileButton>
          <FileButton onChange={handleSyncPurchases} accept=".csv">
            {(props) => (
              <Button {...props} variant="outline" color="blue" leftSection={<IconUpload size={18} />} loading={uploading} radius={0}>
                Sincronizar Compras
              </Button>
            )}
          </FileButton>
          <FileButton onChange={handleSyncSupplyNotifications} accept=".csv">
            {(props) => (
              <Button {...props} variant="outline" color="violet" leftSection={<IconUpload size={18} />} loading={uploading} radius={0}>
                Sincronizar Notificações
              </Button>
            )}
          </FileButton>

          <Popover width={320} position="bottom-end" withArrow shadow="md">
            <Popover.Target>
              <ActionIcon variant="light" color="blue" size="lg" radius={0} title="Ajuda sobre as planilhas">
                <IconHelpCircle size={20} />
              </ActionIcon>
            </Popover.Target>
            <Popover.Dropdown p="xs">
              <Text size="xs" style={{ lineHeight: 1.5 }}>
                A planilha de <strong>Sincronização de Demandas</strong> é baixada da tela <strong>Demandas &gt; Consultar/Cadastrar</strong>.
              </Text>
              <Text size="xs" mt="xs" style={{ lineHeight: 1.5 }}>
                A planilha de <strong>sincronização de Compras</strong> é baixada na tela <strong>Demandas &gt; Consultar Itens</strong>.
              </Text>
              <Text size="xs" mt="xs" style={{ lineHeight: 1.5 }}>
                E a planilha de <strong>sincronização de Notificações</strong> é baixada em <strong>Compra &gt; Notificação de Fornecimento</strong>.
              </Text>
              <Text size="xs" mt="xs" fw={500} style={{ lineHeight: 1.5 }}>
                Todas através do <strong>Sistema Administrativo</strong>.
              </Text>
            </Popover.Dropdown>
          </Popover>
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

      <Group gap="sm" align="flex-end" style={{ width: '100%' }}>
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
                <Checkbox value="Finalizada" label="FINALIZADA" radius={0} size="sm" />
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
        <Menu closeOnItemClick={false} shadow="md" width={220}>
          <Menu.Target>
            <Button 
              variant="default" 
              radius={0} 
              style={{ width: 180, justifyContent: 'space-between' }}
              rightSection={<IconFilter size={14} style={{ opacity: 0.5 }} />}
            >
              <Group gap="xs" wrap="nowrap" style={{ overflow: 'hidden' }}>
                <Text size="sm" truncate>
                  {typeFilter.length === 0 ? 'Todos os Tipos' : 
                   typeFilter.length === 1 ? `Tipo: ${typeFilter[0]}` :
                   `${typeFilter.length} tipos`}
                </Text>
              </Group>
            </Button>
          </Menu.Target>
          <Menu.Dropdown p="xs">
            <Text size="xs" fw={700} mb="xs" c="dimmed">FILTRAR TIPO</Text>
            <Checkbox.Group value={typeFilter} onChange={setTypeFilter}>
              <Stack gap="xs">
                {availableTypes.map(t => (
                  <Checkbox key={t} value={t} label={t.toUpperCase()} radius={0} size="sm" />
                ))}
              </Stack>
            </Checkbox.Group>
            {typeFilter.length > 0 && (
              <>
                <Divider my="xs" />
                <Button variant="subtle" size="compact-xs" fullWidth onClick={() => setTypeFilter([])} radius={0}>
                  Limpar Filtros
                </Button>
              </>
            )}
          </Menu.Dropdown>
        </Menu>
        
        <Menu closeOnItemClick={false} shadow="md" width={220}>
          <Menu.Target>
            <Button 
              variant="default" 
              radius={0} 
              style={{ width: 180, justifyContent: 'space-between' }}
              rightSection={<IconFilter size={14} style={{ opacity: 0.5 }} />}
            >
              <Group gap="xs" wrap="nowrap" style={{ overflow: 'hidden' }}>
                <Text size="sm" truncate>
                  {priorityFilter.length === 0 ? 'Todas as Prioridades' : 
                   priorityFilter.length === 1 ? `Prioridade: ${priorityFilter[0] === 'none' ? 'Sem Prioridade' : priorityFilter[0].toUpperCase()}` :
                   `${priorityFilter.length} prioridades`}
                </Text>
              </Group>
            </Button>
          </Menu.Target>
          <Menu.Dropdown p="xs">
            <Text size="xs" fw={700} mb="xs" c="dimmed">FILTRAR PRIORIDADE</Text>
            <Checkbox.Group value={priorityFilter} onChange={setPriorityFilter}>
              <Stack gap="xs">
                <Checkbox value="alta" label="ALTA" radius={0} size="sm" color="red" />
                <Checkbox value="média" label="MÉDIA" radius={0} size="sm" color="yellow" />
                <Checkbox value="baixa" label="BAIXA" radius={0} size="sm" color="blue" />
                <Checkbox value="none" label="SEM PRIORIDADE" radius={0} size="sm" color="gray" />
              </Stack>
            </Checkbox.Group>
            {priorityFilter.length > 0 && (
              <>
                <Divider my="xs" />
                <Button variant="subtle" size="compact-xs" fullWidth onClick={() => setPriorityFilter([])} radius={0}>
                  Limpar Filtros
                </Button>
              </>
            )}
          </Menu.Dropdown>
        </Menu>
      </Group>

      <Group gap="sm" align="center" wrap="wrap" style={{ width: '100%' }}>
        <Select
          radius={0}
          placeholder="Classificar por"
          data={[
            { value: 'date_desc', label: 'Mais Recentes' },
            { value: 'date_asc', label: 'Mais Antigas' },
            { value: 'priority_desc', label: 'Maior Prioridade' },
            { value: 'priority_asc', label: 'Menor Prioridade' },
          ]}
          value={sortBy}
          onChange={(val) => setSortBy(val || 'date_desc')}
          style={{ width: 180 }}
        />
        <Box style={{ display: 'flex', alignItems: 'center', height: 36 }}>
          <SegmentedControl
            value={projectAssociationFilter}
            onChange={setProjectAssociationFilter}
            data={[
              { label: 'Todos Proj.', value: 'all' },
              { label: 'C/ Projeto', value: 'linked' },
              { label: 'S/ Projeto', value: 'unlinked' },
            ]}
            radius={0}
            size="xs"
          />
        </Box>
        <Box style={{ display: 'flex', alignItems: 'center', height: 36 }}>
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
        <Box style={{ display: 'flex', alignItems: 'center', height: 36 }}>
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
        <Box style={{ display: 'flex', alignItems: 'center', height: 36 }}>
          <Switch
            label="EXIBIR APENAS ARQUIVADAS"
            checked={showArchived}
            onChange={(event) => setShowArchived(event.currentTarget.checked)}
            radius={0}
            size="sm"
            color="indigo"
            styles={{ label: { fontSize: '11px', fontWeight: 700 } }}
          />
        </Box>
        <Button
          variant="subtle"
          color="gray"
          radius={0}
          size="sm"
          onClick={handleResetFilters}
          leftSection={<IconX size={16} />}
          style={{ height: 36 }}
        >
          Resetar Filtros
        </Button>
      </Group>

      <Paper withBorder radius={0} style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <ScrollArea h="100%">
          {loading ? (
            <Center p="xl"><Loader /></Center>
          ) : sortedDemands.length === 0 ? (
            <Center p="xl"><Text c="dimmed">Nenhuma demanda encontrada.</Text></Center>
          ) : (
            <Stack gap={0} p={0}>
              {sortedDemands.map((demand, index) => {
                const isNewInSync = syncMeta && demand.lastSyncId === syncMeta.lastSyncId && demand.lastUpdateType === 'new';
                const isUpdatedInSync = syncMeta && demand.lastSyncId === syncMeta.lastSyncId && demand.lastUpdateType === 'updated';
                const statusChangedToBuying = demand.status === 'Para compras' && 
                                              demand.previousStatus !== 'Para compras' && 
                                              syncMeta && demand.lastSyncId === syncMeta.lastSyncId;
                const isExpanded = expandedDemandId === demand.id;
                const isEditing = editingDemandId === demand.id;
                const linkedProjects = projects.filter(p => 
                  p.id === demand.projectId || 
                  (demand.projectIds && demand.projectIds.includes(p.id)) || 
                  p.demandIds?.includes(demand.id) || 
                  p.demandIds?.includes(demand.id.replace(/\//g, '_'))
                );
                const isProjectLinked = linkedProjects.length > 0;

                return (
                  <Box 
                    key={demand.id} 
                    p="sm" 
                    style={{ 
                      borderBottom: index < sortedDemands.length - 1 ? '1px solid var(--mantine-color-default-border)' : 'none',
                      backgroundColor: isNewInSync ? 'rgba(64, 192, 87, 0.05)' : isUpdatedInSync ? 'rgba(34, 139, 230, 0.05)' : index % 2 === 0 ? 'transparent' : 'rgba(0,0,0,0.02)',
                      cursor: 'pointer',
                      transition: 'background-color 0.2s ease'
                    }}
                    onClick={() => {
                      if (!isEditing) {
                        setExpandedDemandId(isExpanded ? null : demand.id);
                      }
                    }}
                  >
                    <Group justify="space-between" align="flex-start" wrap="nowrap">
                      <Stack gap={4} style={{ flex: 1 }}>
                        <Group gap="xs">
                          {isExpanded ? <IconChevronUp size={16} color="gray" /> : <IconChevronDown size={16} color="gray" />}
                          <Text fw={700} size="sm" c="blue">#{demand.id}</Text>
                          {demand.priority && (() => {
                            const getPriorityColor = (p: string) => {
                              switch (p) {
                                case 'alta': return 'red';
                                case 'média': return 'yellow';
                                case 'baixa': return 'blue';
                                default: return 'gray';
                              }
                            };
                            return (
                              <Badge 
                                size="xs" 
                                variant="filled" 
                                color={getPriorityColor(demand.priority)} 
                                radius={0}
                              >
                                {demand.priority.toUpperCase()}
                              </Badge>
                            );
                          })()}
                          <Divider orientation="vertical" />
                          <Text fw={600} size="sm">{demand.requester}</Text>
                          <Badge size="xs" variant="filled" color={demand.status.toLowerCase() === 'finalizada' ? 'teal' : 'gray'} radius={0}>{demand.status}</Badge>
                          
                          {demand.archived && (
                            <Badge size="xs" variant="filled" color="indigo" radius={0} leftSection={<IconArchive size={10} />}>ARQUIVADA</Badge>
                          )}
                          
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
                          {demand.purchases && demand.purchases.length > 0 && (
                            <Badge 
                              size="xs" 
                              variant="filled" 
                              color="teal" 
                              radius={0}
                            >
                              {demand.purchases.length} {demand.purchases.length === 1 ? 'Compra' : 'Compras'}
                            </Badge>
                          )}
                          {isProjectLinked && (
                            <Menu shadow="md" width={220} position="bottom-start" radius={0}>
                              <Menu.Target>
                                <Button 
                                  size="compact-xs" 
                                  variant="filled" 
                                  color="blue" 
                                  radius={0}
                                  leftSection={<IconFolder size={12} />}
                                  rightSection={<IconChevronDown size={12} />}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {linkedProjects.length === 1 ? linkedProjects[0].name : `${linkedProjects.length} PROJETOS`}
                                </Button>
                              </Menu.Target>
                              <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
                                <Menu.Label>Projetos Vinculados</Menu.Label>
                                {linkedProjects.map((p) => (
                                  <Menu.Item
                                    key={p.id}
                                    leftSection={<IconFolder size={14} color="#228be6" />}
                                    rightSection={<IconExternalLink size={12} style={{ opacity: 0.6 }} />}
                                    onClick={() => onNavigateToProject?.(p.id)}
                                  >
                                    <Text size="xs" truncate>{p.name}</Text>
                                  </Menu.Item>
                                ))}
                              </Menu.Dropdown>
                            </Menu>
                          )}
                          {demand.observations && (
                            <Tooltip label="Possui observações">
                              <IconNotes size={14} color="var(--mantine-color-blue-filled)" />
                            </Tooltip>
                          )}
                        </Group>
                        
                        <Group gap="xs" justify="space-between" wrap="nowrap">
                          <Text size="sm" c="dimmed" lineClamp={isExpanded ? undefined : 2} style={{ flex: 1 }}>
                            {demand.purpose}
                          </Text>
                          <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                            {formatDateTimeSP(demand.registrationDate, 'DD/MM/YYYY')}
                          </Text>
                        </Group>
                      </Stack>
                      
                      <Group gap={4}>
                        <Tooltip label="Vincular a projeto existente">
                          <ActionIcon 
                            variant="subtle" 
                            color="blue" 
                            radius={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDemandForAssociation(demand);
                              setSelectedProjectIdForAssociation(null);
                              setAssociateModalOpened(true);
                            }}
                          >
                            <IconLink size={16} />
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label="Criar projeto a partir desta demanda">
                          <ActionIcon 
                            variant="subtle" 
                            color="teal" 
                            radius={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onCreateProjectWithDemand?.(demand.id);
                            }}
                          >
                            <IconFolderPlus size={16} />
                          </ActionIcon>
                        </Tooltip>
                        <Tooltip label={demand.archived ? "Desarquivar demanda" : "Arquivar demanda"}>
                          <ActionIcon 
                            variant="subtle" 
                            color={demand.archived ? "green" : "red"} 
                            radius={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsDeletingAll(false);
                              setDemandToDelete(demand);
                              setDeleteModalOpened(true);
                            }}
                          >
                            {demand.archived ? <IconArchiveOff size={16} /> : <IconTrash size={16} />}
                          </ActionIcon>
                        </Tooltip>
                      </Group>
                    </Group>

                    {isExpanded && (
                      <Stack mt="md" p="md" style={{ backgroundColor: 'rgba(0,0,0,0.03)', borderLeft: '3px solid var(--mantine-color-blue-filled)' }}>
                        <Group justify="space-between" align="center">
                          <Text size="xs" fw={700} c="dimmed" style={{ textTransform: 'uppercase' }}>Observações</Text>
                          {!isEditing && (
                            <Button 
                              variant="subtle" 
                              size="compact-xs" 
                              radius={0} 
                              leftSection={<IconEdit size={12} />}
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingDemandId(demand.id);
                                setObservationDraft(demand.observations || '');
                              }}
                            >
                              Editar
                            </Button>
                          )}
                        </Group>
                        
                        {isEditing ? (
                          <Stack gap="xs" onClick={(e) => e.stopPropagation()}>
                            <Textarea
                              placeholder="Digite aqui as observações sobre esta demanda..."
                              minRows={3}
                              autosize
                              value={observationDraft}
                              onChange={(e) => setObservationDraft(e.currentTarget.value)}
                              radius={0}
                            />
                            <Group justify="flex-end" gap="xs">
                              <Button 
                                variant="default" 
                                size="xs" 
                                radius={0} 
                                onClick={() => setEditingDemandId(null)}
                                leftSection={<IconX size={14} />}
                              >
                                Cancelar
                              </Button>
                              <Button 
                                size="xs" 
                                radius={0} 
                                onClick={() => handleSaveObservation(demand.id)}
                                leftSection={<IconDeviceFloppy size={14} />}
                              >
                                Gravar
                              </Button>
                            </Group>
                          </Stack>
                        ) : (
                          demand.observations ? (
                            <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                              {demand.observations}
                            </Text>
                          ) : (
                            <Text size="sm" c="dimmed" fs="italic">
                              Nenhuma observação registrada.
                            </Text>
                          )
                        )}
                        
                        <Divider label="Detalhes Adicionais" labelPosition="center" color="rgba(0,0,0,0.05)" />
                        
                        <Group gap="xl">
                          <Stack gap={2} onClick={(e) => e.stopPropagation()}>
                            <Text size="xs" c="dimmed" fw={700}>PRIORIDADE</Text>
                            <Select
                              size="xs"
                              placeholder="Sem prioridade"
                              clearable
                              data={[
                                { value: 'baixa', label: 'Baixa' },
                                { value: 'média', label: 'Média' },
                                { value: 'alta', label: 'Alta' },
                              ]}
                              value={demand.priority || null}
                              onChange={(val) => handleSavePriority(demand.id, val as Priority | null)}
                              radius={0}
                              style={{ width: 130 }}
                            />
                          </Stack>
                          <Stack gap={2}>
                            <Text size="xs" c="dimmed" fw={700}>CENTRO GERENCIAL</Text>
                            <Text size="sm">{demand.managerCenter || '-'}</Text>
                          </Stack>
                          <Stack gap={2}>
                            <Text size="xs" c="dimmed" fw={700}>TIPO</Text>
                            <Text size="sm">{demand.type || '-'}</Text>
                          </Stack>
                          <Stack gap={2}>
                            <Text size="xs" c="dimmed" fw={700}>UNIDADE</Text>
                            <Text size="sm">{demand.unit || '-'}</Text>
                          </Stack>
                          <Stack gap={2}>
                            <Text size="xs" c="dimmed" fw={700}>PNCP</Text>
                            <Text size="sm">{demand.contrFutPNCP || '-'}</Text>
                          </Stack>
                          <Stack gap={2}>
                            <Text size="xs" c="dimmed" fw={700}>COMPRA(S)</Text>
                            <Text size="sm">
                              {demand.purchases && demand.purchases.length > 0 
                                ? demand.purchases.join(', ') 
                                : '-'}
                            </Text>
                          </Stack>
                          {demand.supplyNotificationDate && (
                            <Stack gap={2}>
                              <Text size="xs" c="dimmed" fw={700}>NOTIFICAÇÃO</Text>
                              <Group gap="xs" align="center" style={{ marginTop: '2px' }}>
                                <Badge size="xs" color="teal" variant="light" radius={0}>
                                  {formatDateTimeSP(demand.supplyNotificationDate, 'DD/MM/YYYY')}
                                </Badge>
                              </Group>
                            </Stack>
                          )}
                        </Group>

                        <Divider label="Documentos e Links" labelPosition="center" color="rgba(0,0,0,0.05)" />
                        
                        <Group gap="xl" align="flex-start" style={{ width: '100%' }}>
                          <Stack gap={2} style={{ minWidth: '250px', flex: 1 }} onClick={(e) => e.stopPropagation()}>
                            <Text size="xs" c="dimmed" fw={700}>PASTA GOOGLE DRIVE</Text>
                            {editingDriveId === demand.id ? (
                              <Group gap="xs" wrap="nowrap" align="center" style={{ width: '100%' }}>
                                <TextInput
                                  size="xs"
                                  placeholder="Link da pasta no Google Drive"
                                  value={driveDraft}
                                  onChange={(e) => setDriveDraft(e.currentTarget.value)}
                                  radius={0}
                                  style={{ flex: 1 }}
                                />
                                <ActionIcon 
                                  size="sm" 
                                  color="green" 
                                  variant="filled" 
                                  radius={0}
                                  onClick={() => handleSaveDriveUrl(demand.id)}
                                >
                                  <IconCheck size={14} />
                                </ActionIcon>
                                <ActionIcon 
                                  size="sm" 
                                  color="red" 
                                  variant="subtle" 
                                  radius={0}
                                  onClick={() => setEditingDriveId(null)}
                                >
                                  <IconX size={14} />
                                </ActionIcon>
                              </Group>
                            ) : (
                              <Group gap="xs" wrap="nowrap" align="center">
                                {demand.googleDriveUrl ? (
                                  <Text 
                                    size="sm" 
                                    component="a" 
                                    href={demand.googleDriveUrl} 
                                    target="_blank" 
                                    rel="noreferrer noopener" 
                                    c="blue"
                                    style={{ 
                                      textDecoration: 'underline', 
                                      display: 'inline-flex', 
                                      alignItems: 'center', 
                                      gap: '4px',
                                      wordBreak: 'break-all'
                                    }}
                                  >
                                    Acessar Pasta <IconExternalLink size={12} />
                                  </Text>
                                ) : (
                                  <Text size="sm" c="dimmed" fs="italic">Não informado</Text>
                                )}
                                <ActionIcon 
                                  size="xs" 
                                  variant="subtle" 
                                  color="blue" 
                                  radius={0}
                                  onClick={() => {
                                    setEditingDriveId(demand.id);
                                    setDriveDraft(demand.googleDriveUrl || '');
                                  }}
                                >
                                  <IconEdit size={12} />
                                </ActionIcon>
                              </Group>
                            )}
                          </Stack>

                          <Stack gap={2} style={{ minWidth: '250px', flex: 1 }} onClick={(e) => e.stopPropagation()}>
                            <Text size="xs" c="dimmed" fw={700}>PROCESSO SEI</Text>
                            {editingSeiId === demand.id ? (
                              <Group gap="xs" wrap="nowrap" align="center" style={{ width: '100%' }}>
                                <TextInput
                                  size="xs"
                                  placeholder="Link do processo no SEI"
                                  value={seiDraft}
                                  onChange={(e) => setSeiDraft(e.currentTarget.value)}
                                  radius={0}
                                  style={{ flex: 1 }}
                                />
                                <ActionIcon 
                                  size="sm" 
                                  color="green" 
                                  variant="filled" 
                                  radius={0}
                                  onClick={() => handleSaveSeiUrl(demand.id)}
                                >
                                  <IconCheck size={14} />
                                </ActionIcon>
                                <ActionIcon 
                                  size="sm" 
                                  color="red" 
                                  variant="subtle" 
                                  radius={0}
                                  onClick={() => setEditingSeiId(null)}
                                >
                                  <IconX size={14} />
                                </ActionIcon>
                              </Group>
                            ) : (
                              <Group gap="xs" wrap="nowrap" align="center">
                                {demand.seiProcessUrl ? (
                                  <Text 
                                    size="sm" 
                                    component="a" 
                                    href={demand.seiProcessUrl} 
                                    target="_blank" 
                                    rel="noreferrer noopener" 
                                    c="blue"
                                    style={{ 
                                      textDecoration: 'underline', 
                                      display: 'inline-flex', 
                                      alignItems: 'center', 
                                      gap: '4px',
                                      wordBreak: 'break-all'
                                    }}
                                  >
                                    Acessar Processo <IconExternalLink size={12} />
                                  </Text>
                                ) : (
                                  <Text size="sm" c="dimmed" fs="italic">Não informado</Text>
                                )}
                                <ActionIcon 
                                  size="xs" 
                                  variant="subtle" 
                                  color="blue" 
                                  radius={0}
                                  onClick={() => {
                                    setEditingSeiId(demand.id);
                                    setSeiDraft(demand.seiProcessUrl || '');
                                  }}
                                >
                                  <IconEdit size={12} />
                                </ActionIcon>
                              </Group>
                            )}
                          </Stack>
                        </Group>
                      </Stack>
                    )}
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
        title={isDeletingAll ? "Confirmar Exclusão" : (demandToDelete?.archived ? "Confirmar Desarquivamento" : "Confirmar Arquivamento")}
        radius={0}
        centered
      >
        <Stack>
          <Text size="sm">
            {isDeletingAll 
              ? `TEM CERTEZA? Isso excluirá permanentemente TODAS as ${demands.length} demandas do banco de dados.` 
              : demandToDelete?.archived 
                ? `Deseja realmente desarquivar a demanda #${demandToDelete?.id}?`
                : `Deseja realmente arquivar a demanda #${demandToDelete?.id}? (Ela poderá ser exibida através do filtro de arquivadas)`}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleteModalOpened(false)} radius={0}>
              Cancelar
            </Button>
            <Button 
              color={demandToDelete?.archived ? "green" : "red"} 
              onClick={isDeletingAll ? handleDeleteAllDemands : handleDeleteSingleDemand} 
              radius={0}
            >
              {isDeletingAll 
                ? "Excluir" 
                : demandToDelete?.archived 
                  ? "Desarquivar" 
                  : "Arquivar"}
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal
        opened={associateModalOpened}
        onClose={() => {
          setAssociateModalOpened(false);
          setSelectedDemandForAssociation(null);
          setSelectedProjectIdForAssociation(null);
        }}
        title={<Text fw={700}>Adicionar Demanda a Projeto Existente</Text>}
        radius={0}
        size="md"
        centered
      >
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            Selecione o projeto ao qual deseja associar a demanda <strong>#{selectedDemandForAssociation?.id}</strong>.
          </Text>
          
          <Select
            label="Projeto"
            placeholder="Selecione um projeto"
            data={(projects || [])
              .filter(p => !p.archived && !(
                p.demandIds?.includes(selectedDemandForAssociation?.id || '') ||
                p.demandIds?.includes(selectedDemandForAssociation?.id.replace(/\//g, '_') || '') ||
                p.id === selectedDemandForAssociation?.projectId ||
                (selectedDemandForAssociation?.projectIds && selectedDemandForAssociation.projectIds.includes(p.id))
              ))
              .map(p => ({ value: p.id, label: p.name }))}
            value={selectedProjectIdForAssociation}
            onChange={setSelectedProjectIdForAssociation}
            searchable
            radius={0}
          />
          
          <Group justify="flex-end" mt="md">
            <Button 
              variant="subtle" 
              onClick={() => {
                setAssociateModalOpened(false);
                setSelectedDemandForAssociation(null);
                setSelectedProjectIdForAssociation(null);
              }}
              radius={0}
            >
              Cancelar
            </Button>
            <Button
              disabled={!selectedProjectIdForAssociation}
              onClick={async () => {
                if (selectedDemandForAssociation && selectedProjectIdForAssociation && onAssociateDemandToProject) {
                  await onAssociateDemandToProject(selectedDemandForAssociation.id, selectedProjectIdForAssociation);
                  setAssociateModalOpened(false);
                  setSelectedDemandForAssociation(null);
                  setSelectedProjectIdForAssociation(null);
                }
              }}
              radius={0}
            >
              Confirmar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
