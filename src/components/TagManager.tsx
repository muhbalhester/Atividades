import { useState, useEffect, useMemo } from 'react';
import { 
  Stack, 
  Title, 
  Button, 
  Group, 
  Paper, 
  Text, 
  ActionIcon, 
  TextInput, 
  Modal, 
  Table,
  Badge,
  ColorSwatch,
  CheckIcon,
  Box,
  Select,
  Tooltip
} from '@mantine/core';
import { IconPlus, IconEdit, IconTrash, IconTags, IconUser, IconSettings, IconSearch, IconArrowsSort, IconDice5 } from '@tabler/icons-react';

import { getContrastColor, getNowTimestampSP } from '../utils';

const COLORS = [
  '#228be6', '#12b886', '#fab005', '#fa5252', '#be4bdb', '#7950f2', 
  '#fd7e14', '#40c057', '#15aabf', '#e64980', '#495057', '#868e96',
  '#339af0', '#20c997', '#fcc419', '#ff6b6b', '#da77f2', '#845ef7',
  '#ff922b', '#51cf66', '#3bc9db', '#f06595', '#adb5bd', '#343a40',
  '#1c7ed6', '#0ca678', '#f59f00', '#e03131', '#ae3ec9', '#6741d9',
  '#e8590c', '#2f9e44', '#0b7285', '#c2255e', '#212529', '#f8f9fa'
];
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';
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
  const env = useDbEnv();
  const [tags, setTags] = useState<Tag[]>([]);
  const [modalOpened, setModalOpened] = useState(false);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#228be6');
  const [type, setType] = useState<string>('empty');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<keyof Tag | 'type_label'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    const q = query(
      collection(db, getColName('tags')),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setTags(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Tag)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'tags'));

    return unsubscribe;
  }, [user, env]);

  const handleSubmit = async () => {
    if (!name || !color) return;

    try {
      if (editingTag) {
        await updateDoc(doc(db, getColName('tags'), editingTag.id), { name, color, type });
      } else {
        await addDoc(collection(db, getColName('tags')), {
          name,
          color,
          type,
          ownerId: user.uid,
          createdAt: getNowTimestampSP()
        });
      }
      closeModal();
    } catch (err) {
      handleFirestoreError(err, editingTag ? OperationType.UPDATE : OperationType.CREATE, 'tags');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, getColName('tags'), id));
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

  const handleRandomColor = () => {
    const usedColors = tags.map(t => t.color.toLowerCase());
    
    // Try to find a color from our palette that isn't used
    const unusedPaletteColor = COLORS.find(c => !usedColors.includes(c.toLowerCase()));
    if (unusedPaletteColor) {
      setColor(unusedPaletteColor);
      return;
    }

    // If all palette colors are used, generate a completely random one
    let randomHex;
    let attempts = 0;
    do {
      randomHex = '#' + Math.floor(Math.random()*16777215).toString(16).padStart(6, '0');
      attempts++;
    } while (usedColors.includes(randomHex) && attempts < 50);
    
    setColor(randomHex);
  };

  const filteredAndSortedTags = useMemo(() => {
    let result = [...tags];

    // Filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(t => 
        t.name.toLowerCase().includes(query) || 
        (t.type === 'user' ? 'usuário' : t.type === 'process' ? 'tipo de processo' : 'vazia').includes(query)
      );
    }

    // Sort
    result.sort((a, b) => {
      let valA: any = a[sortBy as keyof Tag];
      let valB: any = b[sortBy as keyof Tag];

      if (sortBy === 'type_label') {
        valA = a.type === 'user' ? 'Usuário' : a.type === 'process' ? 'Tipo de Processo' : 'Vazia';
        valB = b.type === 'user' ? 'Usuário' : b.type === 'process' ? 'Tipo de Processo' : 'Vazia';
      }

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [tags, searchQuery, sortBy, sortOrder]);

  const toggleSort = (field: keyof Tag | 'type_label') => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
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
        <Button leftSection={<IconPlus size={18} />} onClick={() => openModal()} radius={0}>
          Nova Etiqueta
        </Button>
      </Group>

      <Paper p="md" shadow="sm" withBorder radius={0}>
        <Stack gap="md">
          <TextInput
            placeholder="Buscar etiquetas por nome ou tipo..."
            leftSection={<IconSearch size={16} />}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.currentTarget.value)}
            radius={0}
          />

          <Table verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th 
                  onClick={() => toggleSort('name')} 
                  style={{ cursor: 'pointer', userSelect: 'none' }}
                >
                  <Group gap={4}>
                    Nome {sortBy === 'name' && <IconArrowsSort size={14} />}
                  </Group>
                </Table.Th>
                <Table.Th 
                  onClick={() => toggleSort('type_label')} 
                  style={{ cursor: 'pointer', userSelect: 'none' }}
                >
                  <Group gap={4}>
                    Tipo {sortBy === 'type_label' && <IconArrowsSort size={14} />}
                  </Group>
                </Table.Th>
                <Table.Th>Visualização</Table.Th>
                <Table.Th style={{ width: 100 }}>Ações</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredAndSortedTags.map((tag) => (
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
                      radius={0}
                      styles={{
                        label: { color: getContrastColor(tag.color) }
                      }}
                    >
                      {tag.name}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap="xs">
                      <ActionIcon variant="subtle" color="blue" onClick={() => openModal(tag)} radius={0}>
                        <IconEdit size={16} />
                      </ActionIcon>
                      <ActionIcon variant="subtle" color="red" onClick={() => handleDelete(tag.id)} radius={0}>
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {filteredAndSortedTags.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={4}>
                    <Text c="dimmed" ta="center" py="xl">
                      {searchQuery ? 'Nenhuma etiqueta encontrada para esta busca.' : 'Nenhuma etiqueta criada ainda.'}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Stack>
      </Paper>

      <Modal 
        opened={modalOpened} 
        onClose={closeModal} 
        title={editingTag ? "Editar Etiqueta" : "Nova Etiqueta"}
        radius={0}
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
            <Group justify="space-between" mb="xs">
              <Text size="sm" fw={500}>Cor da Etiqueta</Text>
              <Tooltip label="Cor Aleatória (não utilizada)">
                <ActionIcon variant="light" onClick={handleRandomColor} radius={0}>
                  <IconDice5 size={18} />
                </ActionIcon>
              </Tooltip>
            </Group>
            <Group gap="xs">
              {COLORS.map((c) => (
                <ColorSwatch
                  key={c}
                  color={c}
                  component="button"
                  onClick={() => setColor(c)}
                  style={{ cursor: 'pointer', border: color === c ? '2px solid #000' : 'none', color: getContrastColor(c) }}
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
