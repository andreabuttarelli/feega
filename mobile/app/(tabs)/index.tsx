import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../../src/app-state';
import { inProject } from '../../src/transport/hub';
import { useTransport } from '../../src/transport/context';
import type { Thread } from '../../src/transport/types';
import { brand, face, space } from '../../src/theme';
import { Avatar } from '../../src/ui/Avatar';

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

export default function Chats() {
  const transport = useTransport();
  const { project } = useApp();
  const [all, setAll] = useState<Thread[]>([]);
  const threads = inProject(all, project);

  useEffect(() => {
    transport.listThreads().then(setAll);
  }, [transport]);

  return (
    <FlatList
      data={threads}
      keyExtractor={(thread) => thread.id}
      ItemSeparatorComponent={() => <View style={styles.sep} />}
      renderItem={({ item }) => (
        <Pressable style={styles.row} onPress={() => router.push(`/thread/${item.id}`)}>
          <Avatar name={item.agent} size={40} />
          <View style={styles.body}>
            <View style={styles.top}>
              <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.time}>{ago(item.updatedAt)}</Text>
            </View>
            <Text style={item.running ? styles.running : styles.last} numberOfLines={1}>{item.running ? 'working. ' : ''}{item.last}</Text>
            <Text style={styles.meta}>{item.agent.toLowerCase()} · {item.project}</Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.s3, padding: space.s4 },
  body: { flex: 1, gap: 2 },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: space.s2 },
  title: { color: brand.ink, fontFamily: face.strong, fontSize: 18, letterSpacing: -0.3, flex: 1 },
  time: { color: brand.ink3, fontFamily: face.body, fontSize: 13 },
  last: { color: brand.ink2, fontFamily: face.body, fontSize: 15 },
  running: { color: brand.accent, fontFamily: face.body, fontSize: 15 },
  meta: { color: brand.ink3, fontFamily: face.mono, fontSize: 11 },
  sep: { height: 1, backgroundColor: brand.line, marginLeft: 68 }
});
