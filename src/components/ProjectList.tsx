import React, { useState } from 'react';
import { 
  SimpleGrid, 
  Card, 
  Text, 
  Badge, 
  Group, 
  Button, 
  ActionIcon, 
  Menu, 
  Progress,
  Stack,
  Box,
  useMantineColorScheme,
  Alert
} from '@mantine/core';
import { 
  IconFolderOpen, 
  IconDotsVertical, 
  IconEdit, 
  IconTrash, 
  IconBrandGoogleDrive, 
  IconFileText, 
  IconClipboardList, 
  IconCheck,
  IconAlertCircle,
  IconFolderFilled,
  IconArchive,
  IconArchiveOff
} from '@tabler/icons-react';
import { Project, Task, Priority } from '../types';
import { getContrastColor } from '../utils';
import dayjs from 'dayjs';

interface ProjectListProps {
  projects: Project[];
  tasks: Task[];
  onSelectProject: (projectId: string) => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (projectId: string) => void;
  searchTerm: string;
}

export default function ProjectList({
  projects,
  tasks,
  onSelectProject,
  onEditProject,
  onDeleteProject,
  searchTerm
}: ProjectListProps) {
  const { colorScheme } = useMantineColorScheme();
  const [showArchived, setShowArchived] = useState(false);

  // Filter projects based on global search term in the header & archive status
  const filtered = projects.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.description && p.description.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesArchive = showArchived ? true : p.archived !== true;

    return matchesSearch && matchesArchive;
  });

  // Return background/color based on priority
  const getPriorityProps = (priority: Priority) => {
    switch (priority) {
      case 'alta':
        return { color: 'red', label: 'ALTA' };
      case 'média':
        return { color: 'yellow', label: 'MÉDIA' };
      case 'baixa':
        return { color: 'blue', label: 'BAIXA' };
      default:
        return { color: 'gray', label: 'OUTRA' };
    }
  };

  return (
    <Box style={{ flex: 1, display: 'flex', flexDirection: 'column' }} p="xs">
      <Group justify="space-between" mb="lg">
        <Box>
          <Text fw={700} size="xl" mb={4}>Meus Projetos</Text>
          <Text size="xs" c="dimmed">
            Visualize e gerencie todos os projetos ativos, seu progresso de tarefas associadas e links importantes.
          </Text>
        </Box>
        <Group>
          <Button 
            variant="light" 
            color={showArchived ? "blue" : "gray"} 
            size="xs" 
            radius={0}
            leftSection={showArchived ? <IconArchiveOff size={14} /> : <IconArchive size={14} />}
            onClick={() => setShowArchived(!showArchived)}
          >
            {showArchived ? "Ocultar Arquivados" : "Exibir Arquivados"}
          </Button>
          <Badge size="md" variant="light" radius={0}>
            Total: {filtered.length} {filtered.length === 1 ? 'projeto' : 'projetos'}
          </Badge>
          {searchTerm && (
            <Badge size="md" variant="outline" color="orange" radius={0}>
              Filtrado por: "{searchTerm}"
            </Badge>
          )}
        </Group>
      </Group>

      {filtered.length === 0 ? (
        <Alert icon={<IconAlertCircle size={18} />} title="Nenhum projeto encontrado" color="blue" radius={0} mt="lg">
          {searchTerm 
            ? "Nenhum projeto atendeu ao termo de busca informado no cabeçalho do aplicativo." 
            : "Você ainda não possui projetos criados. Comece criando um novo projeto no botão do cabeçalho do aplicativo!"}
        </Alert>
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="md">
          {filtered.map((proj) => {
            // Calculate task progress for this project
            const projectTasks = tasks.filter(t => t.projectId === proj.id);
            const totalTasks = projectTasks.length;
            const completedTasks = projectTasks.filter(t => t.progress === 100).length;
            const progressPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
            const pmProps = getPriorityProps(proj.priority);

            return (
              <Card 
                key={proj.id} 
                shadow="sm" 
                padding="md" 
                withBorder 
                radius={0}
                style={{
                  display: 'flex', 
                  flexDirection: 'column', 
                  justifyContent: 'space-between',
                  minHeight: '230px',
                  borderColor: proj.priority === 'alta' ? 'rgba(250,82,82,0.3)' : undefined
                }}
              >
                <Box>
                  <Group justify="space-between" align="flex-start" mb="xs" wrap="nowrap">
                    <Group gap="xs" wrap="nowrap">
                      <IconFolderFilled size={20} color="#228be6" style={{ flexShrink: 0 }} />
                      <Text fw={700} size="md" style={{ cursor: 'pointer', lineHeight: 1.2 }} onClick={() => onSelectProject(proj.id)}>
                        {proj.name}
                      </Text>
                    </Group>
                    <Menu position="bottom-end">
                      <Menu.Target>
                        <ActionIcon size="sm" variant="subtle" radius={0}>
                          <IconDotsVertical size={16} />
                        </ActionIcon>
                      </Menu.Target>
                      <Menu.Dropdown>
                        <Menu.Item 
                          leftSection={<IconEdit size={14} />} 
                          onClick={() => onEditProject(proj)}
                        >
                          Editar
                        </Menu.Item>
                        <Menu.Item 
                          leftSection={<IconTrash size={14} />} 
                          color="red" 
                          onClick={() => onDeleteProject(proj.id)}
                        >
                          Excluir
                        </Menu.Item>
                      </Menu.Dropdown>
                    </Menu>
                  </Group>

                  {/* Priority and Demanda Details */}
                  <Group gap={6} mb="sm" wrap="wrap">
                    <Badge 
                      size="xs" 
                      variant="filled" 
                      color={pmProps.color} 
                      radius={0}
                      styles={{
                        label: { color: getContrastColor(pmProps.color === 'red' ? '#fa5252' : pmProps.color === 'yellow' ? '#fab005' : '#228be6') }
                      }}
                    >
                      Prioridade {pmProps.label}
                    </Badge>

                    {proj.archived && (
                      <Badge size="xs" variant="outline" color="gray" radius={0}>
                        ARQUIVADO
                      </Badge>
                    )}

                    {proj.demandIds && proj.demandIds.length > 0 && (
                      <Badge size="xs" variant="light" color="cyan" radius={0} leftSection={<IconClipboardList size={10} />}>
                        {proj.demandIds.length} {proj.demandIds.length === 1 ? 'Demanda' : 'Demandas'}
                      </Badge>
                    )}
                  </Group>

                  {/* Description preview */}
                  <Text size="sm" c="dimmed" lineClamp={3} mb="md" style={{ minHeight: '42px', fontSize: '13px' }}>
                    {proj.description || 'Sem descrição cadastrada para este projeto.'}
                  </Text>
                </Box>

                <Stack gap="xs" mt="auto">
                  {/* Task counts and visual progress bar */}
                  <Box>
                    <Group justify="space-between" mb={4}>
                      <Text size="xs" fw={600} c="dimmed">Progresso de Tarefas</Text>
                      <Text size="xs" fw={700}>
                        {completedTasks}/{totalTasks} ({progressPercent}%)
                      </Text>
                    </Group>
                    <Progress 
                      value={progressPercent} 
                      color={progressPercent === 100 ? 'green' : 'blue'}
                      size="sm" 
                      radius={0} 
                    />
                  </Box>

                  {/* Indicators for links */}
                  <Group gap="xs" style={{ minHeight: 18 }}>
                    {proj.googleDriveUrl && (
                      <Group gap={4} title="Google Drive informado">
                        <IconBrandGoogleDrive size={13} color="#40c057" />
                        <Text size="11px" c="dimmed" fw={500}>Drive</Text>
                      </Group>
                    )}
                    {proj.seiProcessUrl && (
                      <Group gap={4} title="Processo SEI informado">
                        <IconFileText size={13} color="#228be6" />
                        <Text size="11px" c="dimmed" fw={500}>SEI</Text>
                      </Group>
                    )}
                  </Group>

                  <Button 
                    variant="light" 
                    color="blue" 
                    size="xs" 
                    fullWidth 
                    radius={0}
                    leftSection={<IconFolderOpen size={14} />}
                    onClick={() => onSelectProject(proj.id)}
                  >
                    Acessar Projeto
                  </Button>
                </Stack>
              </Card>
            );
          })}
        </SimpleGrid>
      )}
    </Box>
  );
}
