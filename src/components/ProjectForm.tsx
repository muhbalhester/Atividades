import { useState, useEffect } from 'react';
import { Modal, TextInput, Textarea, Button, Group, Select, MultiSelect, Text, Loader, Badge, LoadingOverlay, Alert, Box, Stack } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { Project, Priority, Demand } from '../types';
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';
import { collection, query, getDocs, limit, where, orderBy, startAt, endAt } from 'firebase/firestore';

interface ProjectFormProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (project: Partial<Project>) => Promise<void | string | undefined> | void;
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (opened) {
      setName(initialProject?.name || '');
      setDescription(initialProject?.description || '');
      setPriority(initialProject?.priority || 'média');
      setDemandIds(initialProject?.demandIds || []);
      setIsSubmitting(false);
      setSubmitError(null);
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

  const isEdit = Boolean(initialProject && initialProject.id);

  const handleSubmit = async () => {
    if (!name.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit({ name: name.trim(), description, priority, demandIds });
      onClose();
    } catch (err: any) {
      console.error("Erro ao salvar projeto:", err);
      setSubmitError(err?.message || "Ocorreu um erro ao salvar o projeto. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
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
    <Modal 
      opened={opened} 
      onClose={() => {
        if (!isSubmitting) onClose();
      }} 
      title={isEdit ? "Editar Projeto" : "Novo Projeto"} 
      radius={0} 
      size="lg"
      closeOnClickOutside={!isSubmitting}
      closeOnEscape={!isSubmitting}
      withCloseButton={!isSubmitting}
    >
      <Box pos="relative">
        <LoadingOverlay 
          visible={isSubmitting} 
          zIndex={1000}
          overlayProps={{ radius: 0, blur: 2 }} 
          loaderProps={{ 
            children: (
              <Stack align="center" gap="xs" p="md">
                <Loader size="md" color="blue" />
                <Text size="sm" fw={600} ta="center">
                  {isEdit ? "Salvando alterações do projeto..." : "Criando projeto..."}
                </Text>
                <Text size="xs" c="dimmed" ta="center">
                  {isEdit 
                    ? "Por favor, aguarde a atualização dos dados." 
                    : "O aplicativo está criando o projeto. Por favor, aguarde a finalização..."}
                </Text>
              </Stack>
            ) 
          }} 
        />

        {submitError && (
          <Alert icon={<IconAlertCircle size={16} />} color="red" title="Erro ao salvar" mb="md" radius={0}>
            {submitError}
          </Alert>
        )}

        {isSubmitting && (
          <Alert color="blue" mb="md" radius={0} icon={<Loader size={14} color="blue" />}>
            <Text size="xs" fw={500}>
              {isEdit 
                ? "Atualizando projeto no banco de dados..." 
                : "Criando projeto e vinculando as demandas selecionadas... Por favor, aguarde."}
            </Text>
          </Alert>
        )}

        <TextInput
          label="Nome do Projeto"
          placeholder="Digite o nome do projeto"
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          required
          disabled={isSubmitting}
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
            disabled={isSubmitting}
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
          disabled={isSubmitting}
          mb="md"
          radius={0}
          hidePickedOptions
        />

        <Textarea
          label="Descrição"
          placeholder="Digite a descrição do projeto"
          value={description}
          onChange={(e) => setDescription(e.currentTarget.value)}
          disabled={isSubmitting}
          mb="xl"
          radius={0}
          autosize
          minRows={5}
        />
        <Group justify="flex-end">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting} radius={0}>
            Cancelar
          </Button>
          <Button 
            onClick={handleSubmit} 
            loading={isSubmitting}
            disabled={isSubmitting || !name.trim()} 
            radius={0}
          >
            {isEdit ? "Salvar" : (isSubmitting ? "Criando..." : "Criar")}
          </Button>
        </Group>
      </Box>
    </Modal>
  );
}
