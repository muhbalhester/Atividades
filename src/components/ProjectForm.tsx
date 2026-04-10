import { useState } from 'react';
import { Modal, TextInput, Textarea, Button, Group } from '@mantine/core';
import { Project } from '../types';

interface ProjectFormProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (project: Partial<Project>) => void;
  initialProject?: Project | null;
}

export default function ProjectForm({ opened, onClose, onSubmit, initialProject }: ProjectFormProps) {
  const [name, setName] = useState(initialProject?.name || '');
  const [description, setDescription] = useState(initialProject?.description || '');

  const handleSubmit = () => {
    if (!name) return;
    onSubmit({ name, description });
    onClose();
  };

  return (
    <Modal opened={opened} onClose={onClose} title={initialProject ? "Editar Projeto" : "Novo Projeto"} radius={0}>
      <TextInput
        label="Nome do Projeto"
        placeholder="Digite o nome do projeto"
        value={name}
        onChange={(e) => setName(e.currentTarget.value)}
        required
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
      />
      <Group justify="flex-end">
        <Button variant="outline" onClick={onClose} radius={0}>Cancelar</Button>
        <Button onClick={handleSubmit} radius={0}>{initialProject ? "Salvar" : "Criar"}</Button>
      </Group>
    </Modal>
  );
}
