import { useState, useEffect } from 'react';
import { Modal, MultiSelect, Button, Group, Loader, Text } from '@mantine/core';
import { Demand, Project } from '../types';
import { db, getColName, useDbEnv } from '../firebase';
import { collection, query, getDocs, limit, orderBy, startAt, endAt } from 'firebase/firestore';

interface DemandSelectorModalProps {
  opened: boolean;
  onClose: () => void;
  onSave: (demandIds: string[]) => void;
  initialDemandIds: string[];
  projects?: Project[];
}

export default function DemandSelectorModal({ opened, onClose, onSave, initialDemandIds, projects = [] }: DemandSelectorModalProps) {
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

  const getAssociatedProjects = (d: Demand) => {
    return projects.filter(p => 
      p.demandIds?.includes(d.id) || 
      p.demandIds?.includes(d.id.replace(/\//g, '_')) ||
      p.id === d.projectId ||
      (d.projectIds && d.projectIds.includes(p.id))
    );
  };

  const selectData = [
    ...demandIds.map(id => ({ value: id, label: id })),
    ...foundDemands
      .filter(d => !demandIds.includes(d.id) && !d.archived)
      .map(d => {
        const associatedProjects = getAssociatedProjects(d);
        let projectIndicator = '';
        if (associatedProjects.length === 1) {
          projectIndicator = ` [Projeto: ${associatedProjects[0].name}]`;
        } else if (associatedProjects.length > 1) {
          projectIndicator = ` [Projetos: ${associatedProjects.map(p => p.name).join(', ')}]`;
        } else if (d.projectId) {
          projectIndicator = ` [Projeto associado]`;
        }

        return { 
          value: d.id, 
          label: `${d.id} - ${d.requester}${projectIndicator}`,
          disabled: false 
        };
      })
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
