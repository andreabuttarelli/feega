import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../../src/app-state';
import { Home, homeOf, listProjects, type ProjectRow } from '../../src/projects';
import { color, font, radius, space } from '../../src/theme';

const DEMO_NOW = Date.UTC(2026, 11, 20, 12, 0, 0);

const DEMO = homeOf(
  [
    { id: 'd1', name: 'feega-site', framework: 'svelte', lastOpenedAt: '2026-12-20T11:40:00.000Z', lastEditedAt: '2026-12-20T11:55:00.000Z', lastEditedBy: { name: 'Ada' }, presence: [{}], sandbox: null },
    { id: 'd2', name: 'shop', framework: 'next', lastOpenedAt: '2026-12-19T09:00:00.000Z', lastEditedAt: null, lastEditedBy: null, presence: [], sandbox: 'running' }
  ],
  DEMO_NOW
);

const WHERE_LABEL: Record<Home, string> = { [Home.Computer]: 'Your computer', [Home.Cloud]: 'Feega Cloud' };

export default function Projects() {
  const { api, demo, setProject } = useApp();
  const [rows, setRows] = useState<ProjectRow[]>([]);

  useEffect(() => {
    const current = api();
    demo ? setRows(DEMO) : current && listProjects(current).then(setRows, () => setRows([]));
  }, [api, demo]);

  const open = (name: string) => {
    setProject(name);
    router.navigate('/');
  };

  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.id}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<Text style={styles.empty}>No projects yet.</Text>}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" accessibilityLabel={item.name} style={styles.card} onPress={() => open(item.name)}>
          <View style={styles.top}>
            <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
            {item.live ? <View style={styles.live} /> : null}
          </View>
          <Text style={styles.meta}>
            {item.framework ? `${item.framework} · ` : ''}
            {item.activity}
            {item.by ? ` · ${item.by}` : ''}
          </Text>
          <Text style={styles.where}>{WHERE_LABEL[item.where]}</Text>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: space.s4, gap: space.s3 },
  card: { backgroundColor: color.dialog, borderRadius: radius.card, padding: space.s5, gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  name: { color: color.text, fontSize: font.card, fontWeight: '600', flexShrink: 1 },
  live: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.done },
  meta: { color: color.text2, fontSize: font.md },
  where: { color: color.accent, fontSize: font.md },
  empty: { color: color.text2, textAlign: 'center', marginTop: 48 }
});
