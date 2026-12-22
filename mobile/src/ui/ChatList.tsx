import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { color, face, space } from '../theme';
import { useTransport } from '../transport/context';
import { inProject } from '../transport/hub';
import type { Thread } from '../transport/types';
import { Avatar } from './Avatar';
import { ConnectPrompt } from './ConnectPrompt';

const MINUTE_MS = 60_000;
const HOUR_MIN = 60;
const DAY_MIN = 24 * HOUR_MIN;
const NOW = Date.UTC(2026, 11, 20, 10, 0, 0);

function ago(at: number): string {
  const minutes = Math.max(1, Math.round((NOW - at) / MINUTE_MS));
  if (minutes < HOUR_MIN) {
    return `${minutes}m`;
  }

  return minutes < DAY_MIN ? `${Math.round(minutes / HOUR_MIN)}h` : `${Math.round(minutes / DAY_MIN)}d`;
}

export function ChatList({ selected, onPick }: { selected: string | null; onPick: (id: string) => void }) {
  const transport = useTransport();
  const { project } = useApp();
  const [all, setAll] = useState<Thread[]>([]);

  useEffect(() => {
    transport.listThreads().then(setAll);
  }, [transport]);

  return (
    <FlatList
      data={inProject(all, project)}
      keyExtractor={(thread) => thread.id}
      ListEmptyComponent={<ConnectPrompt connectedNote="no chats yet. start one in your editor." offlineNote="no computer connected yet. your agents' chats show up here." />}
      ItemSeparatorComponent={() => <View style={styles.sep} />}
      renderItem={({ item }) => (
        <Pressable style={[styles.row, selected === item.id && styles.selected]} onPress={() => onPick(item.id)}>
          <Avatar name={item.agent} size={40} />
          <View style={styles.body}>
            <View style={styles.top}>
              <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.time}>{ago(item.updatedAt)}</Text>
            </View>
            <Text style={item.running ? styles.running : styles.last} numberOfLines={1}>{item.running ? 'working. ' : ''}{item.last}</Text>
            <Text style={styles.meta}>{item.agent.toLowerCase()} · {item.project}{item.offline ? ' · offline' : ''}</Text>
          </View>
        </Pressable>
      )}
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
