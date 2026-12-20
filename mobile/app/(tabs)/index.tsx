import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../../src/app-state';
import { inProject } from '../../src/transport/hub';
import { useTransport } from '../../src/transport/context';
import type { Thread } from '../../src/transport/types';
import { brand, face, space } from '../../src/theme';
import { Column } from '../../src/layout';
import { Avatar } from '../../src/ui/Avatar';
import { Centered, useLayout } from '../../src/ui/Centered';
import { ConnectPrompt } from '../../src/ui/ConnectPrompt';
import { ThreadView } from '../../src/ui/ThreadView';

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
  const { twoPane } = useLayout();
  const [open, setOpen] = useState<string | null>(null);
  const transport = useTransport();
  const { project } = useApp();
  const [all, setAll] = useState<Thread[]>([]);
  const threads = inProject(all, project);

  useEffect(() => {
    transport.listThreads().then(setAll);
  }, [transport]);

  const pick = (id: string) => (twoPane ? setOpen(id) : router.push(`/thread/${id}`));

  const list = (
    <FlatList
      data={threads}
      keyExtractor={(thread) => thread.id}
      ListEmptyComponent={<ConnectPrompt connectedNote="no chats yet. start one in your editor." offlineNote="no computer connected yet. your agents' chats show up here." />}
      ItemSeparatorComponent={() => <View style={styles.sep} />}
      renderItem={({ item }) => (
        <Pressable style={[styles.row, twoPane && open === item.id && styles.selected]} onPress={() => pick(item.id)}>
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

  if (!twoPane) {
    return <Centered width={Column.List}>{list}</Centered>;
  }

  return (
    <View style={styles.panes}>
      <View style={styles.listPane}>{list}</View>
      <View style={styles.threadPane}>{open ? <ThreadView id={open} /> : <Text style={styles.hint}>pick a chat</Text>}</View>
    </View>
  );
}

const LIST_PANE_WIDTH = 380;

const styles = StyleSheet.create({
  panes: { flex: 1, flexDirection: 'row', backgroundColor: brand.bg },
  listPane: { width: LIST_PANE_WIDTH, borderRightWidth: 1, borderRightColor: brand.line },
  threadPane: { flex: 1, justifyContent: 'center' },
  hint: { color: brand.ink3, fontFamily: face.body, fontSize: 17, textAlign: 'center' },
  selected: { backgroundColor: brand.card },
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
