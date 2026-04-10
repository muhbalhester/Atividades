import { useState, useEffect } from 'react';
import { 
  Stack, 
  Title, 
  Button, 
  Group, 
  Paper, 
  Text, 
  ActionIcon, 
  TextInput, 
  ColorInput, 
  Modal, 
  Table,
  Badge,
  ColorSwatch,
  CheckIcon,
  Box,
  Select
} from '@mantine/core';
import { IconPlus, IconEdit, IconTrash, IconTags, IconUser, IconSettings } from '@tabler/icons-react';

const COLORS = [
  '#228be6', '#12b886', '#fab005', '#fa5252', '#be4bdb', '#7950f2', 
  '#fd7e14', '#40c057', '#15aabf', '#e64980', '#495057', '#868e96'
];
import { db, handleFirestoreError, OperationType } from '../firebase';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  Timestamp, 
  orderBy 
} from 'firebase/firestore';
import { Tag } from '../types';
import { User } from 'firebase/auth';

interface TagManagerProps {
  user: User;
}

export default function TagManager({ user }: TagManagerProps) {
  const [tags, setTags] = useState<Tag[]>([]);
  const [modalOpened, setModalOpened] = useState(false);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#228be6');
  const [type, setType] = useState<string>('empty');

  useEffect(() => {
    const q = query(
      collection(db, 'tags'),
      where('ownerId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setTags(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Tag)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'tags'));

    return unsubscribe;
  }, [user]);

  const handleSubmit = async () => {
    if (!name || !color) return;

    try {
      if (editingTag) {
        await updateDoc(doc(db, 'tags', editingTag.id), { name, color, type });
      } else {
        await addDoc(collection(db, 'tags'), {
          name,
          color,
          type,
          ownerId: user.uid,
          createdAt: Timestamp.now()
        });
      }
      closeModal();
    } catch (err) {
      handleFirestoreError(err, editingTag ? OperationType.UPDATE : OperationType.CREATE, 'tags');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'tags', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tags/${id}`);
    }
  };

  const openModal = (tag?: Tag) => {
    if (tag) {
      setEditingTag(tag);
      setName(tag.name);
      setColor(tag.color);
      setType(tag.type || 'empty');
    } else {
      setEditingTag(null);
      setName('');
      setColor('#228be6');
      setType('empty');
    }
    setModalOpened(true);
  };

  const closeModal = () => {
    setModalOpened(false);
    setEditingTag(null);
    setName('');
    setColor('#228be6');
    setType('empty');
  };

  const getTagIcon = (tagType?: string) => {
    if (tagType === 'user') return <IconUser size={12} />;
    if (tagType === 'process') return <IconSettings size={12} />;
    return null;
  };

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Group>
          <IconTags size={28} color="#228be6" />
          <Title order={2}>Gerenciar Etiquetas</Title>
        </Group>
        <Button leftSection={<IconPlus size={18} />} onClick={() => openModal()}>
          Nova Etiqueta
        </Button>
      </Group>

      <Paper p="md" shadow="sm" withBorder>
        <Table verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Nome</Table.Th>
              <Table.Th>Tipo</Table.Th>
              <Table.Th>Visualização</Table.Th>
              <Table.Th>Cor (Hex)</Table.Th>
              <Table.Th style={{ width: 100 }}>Ações</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {tags.map((tag) => (
              <Table.Tr key={tag.id}>
                <Table.Td>
                  <Text fw={500}>{tag.name}</Text>
                </Table.Td>
                <Table.Td>
                  <Text size="sm" c="dimmed">
                    {tag.type === 'user' ? 'Usuário' : tag.type === 'process' ? 'Tipo de Processo' : 'Vazia'}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Badge 
                    color={tag.color} 
                    variant="filled" 
                    leftSection={getTagIcon(tag.type)}
                  >
                    {tag.name}
                  </Badge>
                </Table.Td>
                <Table.Td>
                  <Text size="sm" ff="monospace">{tag.color}</Text>
                </Table.Td>
                <Table.Td>
                  <Group gap="xs">
                    <ActionIcon variant="subtle" color="blue" onClick={() => openModal(tag)}>
                      <IconEdit size={16} />
                    </ActionIcon>
                    <ActionIcon variant="subtle" color="red" onClick={() => handleDelete(tag.id)}>
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
            {tags.length === 0 && (
              <Table.Tr>
                <Table.Td colSpan={4}>
                  <Text c="dimmed" ta="center" py="xl">Nenhuma etiqueta criada ainda.</Text>
                </Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      </Paper>

      <Modal 
        opened={modalOpened} 
        onClose={closeModal} 
        title={editingTag ? "Editar Etiqueta" : "Nova Etiqueta"}
      >
        <Stack gap="md">
          <TextInput
            label="Nome da Etiqueta"
            placeholder="Ex: Urgente, Design, etc"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            required
            radius={0}
          />
          <Select
            label="Tipologia"
            placeholder="Selecione o tipo da etiqueta"
            data={[
              { value: 'empty', label: 'Vazia' },
              { value: 'user', label: 'Usuário' },
              { value: 'process', label: 'Tipo de Processo' },
            ]}
            value={type}
            onChange={(val) => setType(val || 'empty')}
            radius={0}
          />
          <Box>
            <Text size="sm" fw={500} mb="xs">Cor da Etiqueta</Text>
            <Group gap="xs">
              {COLORS.map((c) => (
                <ColorSwatch
                  key={c}
                  color={c}
                  component="button"
                  onClick={() => setColor(c)}
                  style={{ cursor: 'pointer', border: color === c ? '2px solid #000' : 'none' }}
                >
                  {color === c && <CheckIcon size={12} />}
                </ColorSwatch>
              ))}
            </Group>
          </Box>
          <Group justify="flex-end" mt="md">
            <Button variant="outline" onClick={closeModal} radius={0}>Cancelar</Button>
            <Button onClick={handleSubmit} radius={0}>{editingTag ? "Salvar" : "Criar"}</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
