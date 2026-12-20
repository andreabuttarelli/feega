import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { deviceOnline } from '../../src/account';
import { useApp } from '../../src/app-state';
import { Home, homeOf, listProjects, type ProjectRow } from '../../src/projects';
import { Column } from '../../src/layout';
import { brand, face, radius, space } from '../../src/theme';
import { Centered, useLayout } from '../../src/ui/Centered';

const DEMO_NOW = Date.UTC(2026, 11, 20, 12, 0, 0);

const DEMO = homeOf(
  [
    { id: 'd1', name: 'feega-site', framework: 'svelte', lastOpenedAt: '2026-12-20T11:40:00.000Z', lastEditedAt: '2026-12-20T11:55:00.000Z', lastEditedBy: { name: 'Ada' }, presence: [{}], sandbox: null },
    { id: 'd2', name: 'shop', framework: 'next', lastOpenedAt: '2026-12-19T09:00:00.000Z', lastEditedAt: null, lastEditedBy: null, presence: [], sandbox: 'running' }
  ],
  DEMO_NOW
);

const WHERE_LABEL: Record<Home, string> = { [Home.Computer]: 'your computer', [Home.Cloud]: 'feega cloud' };

export default function Projects() {
  const { api, demo, setProject } = useApp();
  const [rows, setRows] = useState<ProjectRow[]>([]);
  const [note, setNote] = useState('');
  const { columns } = useLayout();

  useEffect(() => {
    const current = api();
    demo ? setRows(DEMO) : current && listProjects(current).then((found) => (setNote(''), setRows(found)), () => setNote(deviceOnline() ? 'could not reach feega, the request may be blocked.' : 'no network.'));
  }, [api, demo]);

  const open = (name: string) => {
    setProject(name);
    router.navigate('/');
  };

  return (
    <Centered width={columns > 1 ? Column.Grid : Column.List}>
    <FlatList
      key={columns}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? styles.wrap : undefined}
      data={rows}
      keyExtractor={(row) => row.id}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<Text style={styles.empty}>{note || 'no projects yet.'}</Text>}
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
          <Text style={[styles.where, item.where === Home.Cloud && styles.cloud]}>{WHERE_LABEL[item.where]}</Text>
        </Pressable>
      )}
    />
    </Centered>
  );
}

const styles = StyleSheet.create({
  list: { padding: space.s4, gap: space.s3 },
  wrap: { gap: space.s3 },
  card: { flex: 1, backgroundColor: brand.card, borderWidth: 1, borderColor: brand.line, borderRadius: radius.card, padding: space.s5, gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  name: { color: brand.ink, fontFamily: face.strong, fontSize: 24, letterSpacing: -0.8, flexShrink: 1 },
  live: { width: 8, height: 8, borderRadius: 4, backgroundColor: brand.accent },
  meta: { color: brand.ink3, fontFamily: face.body, fontSize: 15 },
  where: { color: brand.accentSoft, fontFamily: face.strong, fontSize: 15 },
  cloud: { color: brand.blue },
  empty: { color: brand.ink3, fontFamily: face.body, textAlign: 'center', marginTop: 48 }
});
