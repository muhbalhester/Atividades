import { useState, useEffect } from 'react';
import { Modal, TextInput, Textarea, Button, Group, Select, MultiSelect, Text, Loader, Badge } from '@mantine/core';
import { Project, Priority, Demand } from '../types';
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';
import { collection, query, getDocs, limit, where, orderBy, startAt, endAt } from 'firebase/firestore';

interface ProjectFormProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (project: Partial<Project>) => void;
  initialProject?: Project | null;
  projects?: Project[];
}

export default function ProjectForm({ opened, onClose, onSubmit, initialProject, projects = [] }: ProjectFormProps) {
  const env = useDbEnv();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('média');
  const [demandIds, setDemandIds] = useState<string[]>([]);
  const [searchDemand, setSearchDemand] = useState('');
  const [foundDemands, setFoundDemands] = useState<Demand[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (opened) {
      setName(initialProject?.name || '');
      setDescription(initialProject?.description || '');
      setPriority(initialProject?.priority || 'média');
      setDemandIds(initialProject?.demandIds || []);
    }
  }, [opened, initialProject]);

  useEffect(() => {
    const fetchDemands = async () => {
      if (searchDemand.length < 2) {
        setFoundDemands([]);
        return;
      }

      setSearching(true);
      try {
        const sanitizedSearch = searchDemand.replace(/\//g, '_');
        // We search by the sanitized ID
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

  const handleSubmit = () => {
    if (!name) return;
    onSubmit({ name, description, priority, demandIds });
    onClose();
  };

  // Prepare data for MultiSelect
  // We want to combine already selected demandIds with foundDemands to ensure they are always visible
  // But wait, demandIds contains the original IDs (with /)
  const allAvailableDemands = [...foundDemands];
  
  // If we have selected IDs that are not in foundDemands, we should probably fetch them? 
  // For now, let's just make sure the selected IDs are part of the data options so they show up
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
    <Modal opened={opened} onClose={onClose} title={initialProject ? "Editar Projeto" : "Novo Projeto"} radius={0} size="lg">
      <TextInput
        label="Nome do Projeto"
        placeholder="Digite o nome do projeto"
        value={name}
        onChange={(e) => setName(e.currentTarget.value)}
        required
        mb="md"
        radius={0}
      />
      
      <Group grow mb="md">
        <Select
          label="Prioridade"
          placeholder="Selecione a prioridade"
          data={[
            { value: 'baixa', label: 'Baixa' },
            { value: 'média', label: 'Média' },
            { value: 'alta', label: 'Alta' },
          ]}
          value={priority}
          onChange={(val) => setPriority(val as Priority)}
          radius={0}
        />
      </Group>

      <MultiSelect
        label="Demandas Associadas"
        description="Digite o número da demanda para buscar"
        placeholder="Busque por número da demanda (ex: 123/2026)"
        data={selectData}
        value={demandIds}
        onChange={setDemandIds}
        searchable
        searchValue={searchDemand}
        onSearchChange={setSearchDemand}
        nothingFoundMessage={searching ? <Loader size="xs" /> : "Nenhuma demanda encontrada"}
        mb="md"
        radius={0}
        hidePickedOptions
      />

      <Textarea
        label="Descrição"
        placeholder="Digite a descrição do projeto"
        value={description}
        onChange={(e) => setDescription(e.currentTarget.value)}
        mb="xl"
        radius={0}
        autosize
        minRows={5}
      />
      <Group justify="flex-end">
        <Button variant="outline" onClick={onClose} radius={0}>Cancelar</Button>
        <Button onClick={handleSubmit} radius={0}>{initialProject ? "Salvar" : "Criar"}</Button>
      </Group>
    </Modal>
  );
}
