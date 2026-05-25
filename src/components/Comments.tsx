import { useState, useEffect } from 'react';
import { Box, Text, Paper, Stack, TextInput, ActionIcon, Group, Avatar, ScrollArea, Divider, Badge, useMantineColorScheme } from '@mantine/core';
import { IconSend, IconMessage2, IconRobot } from '@tabler/icons-react';
import { collection, query, where, orderBy, onSnapshot, addDoc, Timestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, getColName, useDbEnv } from '../firebase';
import { ProjectComment } from '../types';
import { User } from 'firebase/auth';
import { getNowTimestampSP, formatDateTimeSP } from '../utils';

interface CommentsProps {
  projectId: string;
  user: User;
}

export default function Comments({ projectId, user }: CommentsProps) {
  const env = useDbEnv();
  const { colorScheme } = useMantineColorScheme();
  const [comments, setComments] = useState<ProjectComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(
      collection(db, getColName('comments')),
      where('projectId', '==', projectId),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setComments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProjectComment)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'comments'));

    return unsubscribe;
  }, [projectId, env]);

  const handleSubmit = async () => {
    if (!newComment.trim() || submitting) return;

    setSubmitting(true);
    try {
      await addDoc(collection(db, getColName('comments')), {
        projectId,
        text: newComment.trim(),
        userId: user.uid,
        userName: user.displayName || user.email || 'Usuário',
        userPhoto: user.photoURL,
        createdAt: getNowTimestampSP()
      });
      setNewComment('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'comments');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Box p={8} style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
        <TextInput
          placeholder="Escreva um comentário..."
          size="xs"
          value={newComment}
          onChange={(e) => setNewComment(e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          rightSection={
            <ActionIcon 
              variant="light" 
              color="blue" 
              onClick={handleSubmit} 
              loading={submitting}
              disabled={!newComment.trim()}
              size="xs"
            >
              <IconSend size={14} />
            </ActionIcon>
          }
          radius={0}
        />
      </Box>

      <ScrollArea style={{ flex: 1 }} p={8}>
        <Stack gap={8}>
          {comments.length === 0 ? (
            <Box style={{ textAlign: 'center', padding: '20px 0' }}>
              <IconMessage2 size={30} color="gray" style={{ opacity: 0.3 }} />
              <Text c="dimmed" size="xs" mt={4}>Nenhum comentário ainda.</Text>
            </Box>
          ) : (
            comments.map((comment) => (
              <Box key={comment.id}>
                <Group align="flex-start" gap={6}>
                  <Avatar src={comment.userPhoto} radius={0} size="xs" color={comment.isSystem ? 'gray' : 'blue'}>
                    {comment.isSystem ? <IconRobot size={12} /> : comment.userName.charAt(0)}
                  </Avatar>
                  <Box style={{ flex: 1 }}>
                    <Group justify="space-between" mb={1}>
                      <Group gap={4}>
                        <Text size="md" fw={700}>{comment.userName}</Text>
                        {comment.isSystem && (
                          <Badge size="xs" variant="light" color="gray" radius={0} style={{ fontSize: '10px', height: '16px' }}>Sistema</Badge>
                        )}
                      </Group>
                      <Text size="sm" c="dimmed">
                        {formatDateTimeSP(comment.createdAt, 'D MMM, HH:mm')}
                      </Text>
                    </Group>
                    <Paper 
                      p={6} 
                      withBorder 
                      radius={0} 
                      bg={comment.isSystem ? (colorScheme === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)') : 'transparent'}
                      style={{ 
                        borderStyle: comment.isSystem ? 'dashed' : 'solid',
                        borderColor: comment.isSystem ? (colorScheme === 'dark' ? 'var(--mantine-color-dark-4)' : 'var(--mantine-color-gray-4)') : undefined
                      }}
                    >
                      <Text 
                        size="md" 
                        style={{ 
                          whiteSpace: 'pre-wrap',
                          fontStyle: comment.isSystem ? 'italic' : 'normal',
                          color: comment.isSystem ? 'var(--mantine-color-dimmed)' : undefined
                        }}
                      >
                        {comment.text}
                      </Text>
                    </Paper>
                  </Box>
                </Group>
              </Box>
            ))
          )}
        </Stack>
      </ScrollArea>
    </Box>
  );
}
