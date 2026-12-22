import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ageOf } from '../age';
import { useApp } from '../app-state';
import { color, face, space } from '../theme';
import { useTransport } from '../transport/context';
import { inProject } from '../transport/hub';
import type { Thread } from '../transport/types';
import { relativeTo } from '../state/project-path';
import { ChatStatus, LABEL, statusOf } from '../state/status';
import { whoOf } from '../state/who';
import { Avatar } from './Avatar';
import { ConnectPrompt } from './ConnectPrompt';
import { StatusBanner } from './StatusBanner';
import { useRoster } from './use-crew';

const LIST_POLL_MS = 4000;

export function ChatList({ selected, onPick }: { selected: string | null; onPick: (id: string) => void }) {
  const transport = useTransport();
  const { project } = useApp();
  const [all, setAll] = useState<Thread[]>([]);
  const { roster } = useRoster();

  useEffect(() => {
    const read = () => transport.listThreads().then(setAll, () => undefined);
    read();
    const timer = setInterval(read, LIST_POLL_MS);

    return () => clearInterval(timer);
  }, [transport]);

  return (
    <FlatList
      data={inProject(all, project)}
      keyExtractor={(thread) => thread.id}
      ListHeaderComponent={<StatusBanner />}
      ListEmptyComponent={<ConnectPrompt connectedNote="no chats yet. start one in your editor." offlineNote="no computer connected yet. your agents' chats show up here." />}
      ItemSeparatorComponent={() => <View style={styles.sep} />}
      renderItem={({ item }) => {
        const who = whoOf(item, roster);
        const status = statusOf({ running: item.running, waiting: item.waiting ?? false });

        return (
        <Pressable style={[styles.row, selected === item.id && styles.selected]} onPress={() => onPick(item.id)}>
          <Avatar name={who.seed} size={40} />
          <View style={styles.body}>
            <View style={styles.top}>
              <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.time}>{ageOf(item.updatedAt, Date.now())}</Text>
            </View>
            <Text style={status === ChatStatus.Idle ? styles.last : styles.running} numberOfLines={1}>{status === ChatStatus.Idle ? '' : `${LABEL[status]}. `}{relativeTo(item.cwd, item.last)}</Text>
            <Text style={styles.meta}>{[who.name.toLowerCase(), item.project, item.offline ? 'offline' : ''].filter(Boolean).join(' · ')}</Text>
          </View>
        </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  selected: { backgroundColor: color.card },
  row: { flexDirection: 'row', gap: space.s3, padding: space.s4 },
  body: { flex: 1, gap: 2 },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: space.s2 },
  title: { color: color.text, fontFamily: face.strong, fontSize: 15, flex: 1 },
  time: { color: color.text3, fontFamily: face.body, fontSize: 12 },
  last: { color: color.text2, fontFamily: face.body, fontSize: 14 },
  running: { color: color.statusInk, fontFamily: face.body, fontSize: 14 },
  meta: { color: color.text3, fontFamily: face.mono, fontSize: 11 },
  sep: { height: 1, backgroundColor: color.divider, marginLeft: 68 }
});
