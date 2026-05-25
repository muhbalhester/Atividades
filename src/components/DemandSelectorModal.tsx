import { useState, useEffect } from 'react';
import { Modal, MultiSelect, Button, Group, Loader, Text } from '@mantine/core';
import { Demand } from '../types';
import { db, getColName, useDbEnv } from '../firebase';
import { collection, query, getDocs, limit, orderBy, startAt, endAt } from 'firebase/firestore';

interface DemandSelectorModalProps {
  opened: boolean;
  onClose: () => void;
  onSave: (demandIds: string[]) => void;
  initialDemandIds: string[];
}

export default function DemandSelectorModal({ opened, onClose, onSave, initialDemandIds }: DemandSelectorModalProps) {
  const env = useDbEnv();
  const [demandIds, setDemandIds] = useState<string[]>([]);
  const [searchDemand, setSearchDemand] = useState('');
  const [foundDemands, setFoundDemands] = useState<Demand[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (opened) {
      setDemandIds(initialDemandIds || []);
      setSearchDemand('');
    }
  }, [opened, initialDemandIds]);

  useEffect(() => {
    const fetchDemands = async () => {
      if (searchDemand.length < 2) {
        setFoundDemands([]);
        return;
      }

      setSearching(true);
      try {
        const sanitizedSearch = searchDemand.replace(/\//g, '_');
        const q = query(
          collection(db, getColName('demands')),
          orderBy('id'),
          startAt(sanitizedSearch),
          endAt(sanitizedSearch + '\uf8ff'),
          limit(10)
        );
        
        const snapshot = await getDocs(q);
        const results = snapshot.docs.map(doc => doc.data() as Demand);
        setFoundDemands(results);
      } catch (err) {
        console.error("Error searching demands:", err);
      } finally {
        setSearching(false);
      }
    };

    const timeoutId = setTimeout(fetchDemands, 500);
    return () => clearTimeout(timeoutId);
  }, [searchDemand, env]);

  const selectData = [
    ...demandIds.map(id => ({ value: id, label: id })),
    ...foundDemands
      .filter(d => !demandIds.includes(d.id) && !d.archived)
      .map(d => ({ 
        value: d.id, 
        label: `${d.id} - ${d.requester}${d.projectId ? ' (OCUPADA)' : ''}`,
        disabled: !!d.projectId 
      }))
  ];

  return (
    <Modal 
      opened={opened} 
      onClose={onClose} 
      title="Editar Demandas Associadas" 
      radius={0} 
      size="md"
    >
      <MultiSelect
        label="Vincular Demandas"
        description="Digite o número da demanda para buscar e selecionar"
        placeholder="Ex: 123/2026"
        data={selectData}
        value={demandIds}
        onChange={setDemandIds}
        searchable
        searchValue={searchDemand}
        onSearchChange={setSearchDemand}
        nothingFoundMessage={searching ? <Loader size="xs" /> : "Nenhuma demanda encontrada"}
        mb="xl"
        radius={0}
        hidePickedOptions
      />

      <Group justify="flex-end">
        <Button variant="outline" onClick={onClose} radius={0}>Cancelar</Button>
        <Button onClick={() => onSave(demandIds)} radius={0}>Salvar</Button>
      </Group>
    </Modal>
  );
}
