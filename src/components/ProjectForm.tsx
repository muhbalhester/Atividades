import { useState, useEffect } from 'react';
import { Modal, TextInput, Textarea, Button, Group, Select } from '@mantine/core';
import { Project, Priority } from '../types';

interface ProjectFormProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (project: Partial<Project>) => void;
  initialProject?: Project | null;
}

export default function ProjectForm({ opened, onClose, onSubmit, initialProject }: ProjectFormProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('média');

  useEffect(() => {
    if (opened) {
      setName(initialProject?.name || '');
      setDescription(initialProject?.description || '');
      setPriority(initialProject?.priority || 'média');
    }
  }, [opened, initialProject]);

  const handleSubmit = () => {
    if (!name) return;
    onSubmit({ name, description, priority });
    onClose();
  };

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
        mb="md"
        radius={0}
      />
      <Textarea
        label="Descrição"
        placeholder="Digite a descrição do projeto"
        value={description}
        onChange={(e) => setDescription(e.currentTarget.value)}
        mb="xl"
        radius={0}
        autosize
        minRows={10}
      />
      <Group justify="flex-end">
        <Button variant="outline" onClick={onClose} radius={0}>Cancelar</Button>
        <Button onClick={handleSubmit} radius={0}>{initialProject ? "Salvar" : "Criar"}</Button>
      </Group>
    </Modal>
  );
}
