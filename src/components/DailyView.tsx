import { useState, useMemo } from 'react';
import { 
  Stack, 
  Title, 
  Group, 
  Paper, 
  Text, 
  Badge, 
  Table, 
  Checkbox, 
  Box,
  Divider,
  List,
  ThemeIcon,
  Avatar
} from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { 
  IconCalendar, 
  IconChecklist, 
  IconMessage2, 
  IconFolder, 
  IconUser, 
  IconSettings,
  IconClock
} from '@tabler/icons-react';
import { Task, Project, ProjectComment, Tag } from '../types';
import { getContrastColor, dayjs, getNowSP, formatDateTimeSP } from '../utils';

interface DailyViewProps {
  tasks: Task[];
  projects: Project[];
  comments: ProjectComment[];
  tags: Tag[];
}

export default function DailyView({ tasks, projects, comments, tags }: DailyViewProps) {
  const [selectedDate, setSelectedDate] = useState<Date | null>(getNowSP());
  const [showTasks, setShowTasks] = useState(true);
  const [showComments, setShowComments] = useState(true);

  const filteredData = useMemo(() => {
    if (!selectedDate) return { dailyTasks: [], dailyComments: [] };

    const startOfDay = dayjs(selectedDate).tz('America/Sao_Paulo').startOf('day');
    const endOfDay = dayjs(selectedDate).tz('America/Sao_Paulo').endOf('day');

    const dailyTasks = tasks.filter(task => {
      const taskStart = dayjs(task.startDate.toDate()).tz('America/Sao_Paulo');
      const taskEnd = dayjs(task.endDate.toDate()).tz('America/Sao_Paulo');
      // A tarefa está em execução se houver sobreposição com o dia selecionado
      return taskStart.isBefore(endOfDay) && taskEnd.isAfter(startOfDay);
    });

    const dailyComments = comments.filter(comment => {
      const commentDate = dayjs(comment.createdAt.toDate()).tz('America/Sao_Paulo');
      return commentDate.isBetween(startOfDay, endOfDay, 'minute', '[]');
    });

    return { dailyTasks, dailyComments };
  }, [selectedDate, tasks, comments]);

  const getTagIcon = (tagType?: string) => {
    if (tagType === 'user') return <IconUser size={10} />;
    if (tagType === 'process') return <IconSettings size={10} />;
    return null;
  };

  return (
    <Stack gap="md">
      <Group justify="space-between" align="center">
        <Group>
          <IconCalendar size={28} color="#228be6" />
          <Title order={2}>Visão Diária</Title>
        </Group>
        
        <Group>
          <DatePickerInput
            placeholder="Selecione uma data"
            value={selectedDate}
            onChange={setSelectedDate}
            leftSection={<IconCalendar size={18} />}
            radius={0}
            clearable={false}
            locale="pt-br"
            style={{ width: 220 }}
          />
        </Group>
      </Group>

      <Paper p="md" shadow="sm" withBorder radius={0}>
        <Group mb="md">
          <Text fw={700} size="sm">Filtros:</Text>
          <Checkbox 
            label="Tarefas" 
            checked={showTasks} 
            onChange={(e) => setShowTasks(e.currentTarget.checked)} 
            radius={0}
          />
          <Checkbox 
            label="Comentários" 
            checked={showComments} 
            onChange={(e) => setShowComments(e.currentTarget.checked)} 
            radius={0}
          />
        </Group>

        <Stack gap="xl">
          {showTasks && (
            <Box>
              <Group mb="xs">
                <IconChecklist size={20} color="#228be6" />
                <Title order={4}>Tarefas do Dia</Title>
                <Badge variant="light" radius={0}>{filteredData.dailyTasks.length}</Badge>
              </Group>
              
              <Table verticalSpacing="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Tarefa</Table.Th>
                    <Table.Th>Etiquetas</Table.Th>
                    <Table.Th>Projeto</Table.Th>
                    <Table.Th>Prazo Final</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {filteredData.dailyTasks.map((task) => {
                    const project = projects.find(p => p.id === task.projectId);
                    return (
                      <Table.Tr key={task.id}>
                        <Table.Td>
                          <Text fw={500}>{task.title}</Text>
                        </Table.Td>
                        <Table.Td>
                          <Group gap={4}>
                            {task.tags.map(tagName => {
                              const tag = tags.find(t => t.name === tagName);
                              return (
                                <Badge 
                                  key={tagName} 
                                  size="xs" 
                                  variant="filled" 
                                  color={tag?.color || 'blue'}
                                  radius={0}
                                  leftSection={getTagIcon(tag?.type)}
                                  styles={{
                                    label: { color: getContrastColor(tag?.color || '#228be6') }
                                  }}
                                >
                                  {tagName}
                                </Badge>
                              );
                            })}
                          </Group>
                        </Table.Td>
                        <Table.Td>
                          <Group gap={4} wrap="nowrap">
                            <IconFolder size={14} color="gray" />
                            <Text size="sm">{project?.name || 'Projeto não encontrado'}</Text>
                          </Group>
                        </Table.Td>
                        <Table.Td>
                          <Group gap={4}>
                            <IconClock size={14} color={dayjs().tz('America/Sao_Paulo').isAfter(task.endDate.toDate()) ? 'red' : 'gray'} />
                            <Text size="sm" c={dayjs().tz('America/Sao_Paulo').isAfter(task.endDate.toDate()) ? 'red' : 'inherit'}>
                              {formatDateTimeSP(task.endDate, 'DD/MM/YYYY')}
                            </Text>
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                  {filteredData.dailyTasks.length === 0 && (
                    <Table.Tr>
                      <Table.Td colSpan={4}>
                        <Text c="dimmed" ta="center" py="md">Nenhuma tarefa em execução para este dia.</Text>
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            </Box>
          )}

          {showTasks && showComments && <Divider />}

          {showComments && (
            <Box>
              <Group mb="xs">
                <IconMessage2 size={20} color="#228be6" />
                <Title order={4}>Comentários do Dia</Title>
                <Badge variant="light" radius={0}>{filteredData.dailyComments.length}</Badge>
              </Group>
              
              <List spacing="sm" listStyleType="none">
                {filteredData.dailyComments.map(comment => {
                  const project = projects.find(p => p.id === comment.projectId);
                  return (
                    <List.Item key={comment.id} mb="sm">
                      <Paper p="xs" withBorder radius={0} bg={comment.isSystem ? 'gray.0' : 'transparent'}>
                        <Group align="flex-start" wrap="nowrap">
                          <Avatar src={comment.userPhoto} radius="xl" size="sm">
                            {comment.userName.charAt(0)}
                          </Avatar>
                          <Stack gap={2} style={{ flex: 1 }}>
                            <Group justify="space-between">
                              <Text size="xs" fw={700}>{comment.userName}</Text>
                              <Text size="xs" c="dimmed">
                                {formatDateTimeSP(comment.createdAt, 'HH:mm')}
                              </Text>
                            </Group>
                            <Text size="sm" style={{ fontStyle: comment.isSystem ? 'italic' : 'normal' }}>
                              {comment.text}
                            </Text>
                            <Group gap={4} mt={4}>
                              <IconFolder size={10} color="gray" />
                              <Text size="10px" c="dimmed">{project?.name}</Text>
                            </Group>
                          </Stack>
                        </Group>
                      </Paper>
                    </List.Item>
                  );
                })}
                {filteredData.dailyComments.length === 0 && (
                  <Text c="dimmed" ta="center" py="md">Nenhum comentário registrado para este dia.</Text>
                )}
              </List>
            </Box>
          )}
        </Stack>
      </Paper>
    </Stack>
  );
}
