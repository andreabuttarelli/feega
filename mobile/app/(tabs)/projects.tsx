import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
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

enum Load {
  Loading = 'loading',
  Ready = 'ready',
  Failed = 'failed'
}

const WHERE_LABEL: Record<Home, string> = { [Home.Computer]: 'your computer', [Home.Cloud]: 'feega cloud' };

function Empty({ load, note, retry }: { load: Load; note: string; retry: () => void }) {
  if (load === Load.Loading) {
    return <ActivityIndicator accessibilityLabel="loading projects" color={brand.accent} style={styles.empty} />;
  }

  if (load === Load.Failed) {
    return (
      <View style={styles.failed}>
        <Text style={styles.emptyText}>{note}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="try again" style={styles.retry} onPress={retry}>
          <Text style={styles.retryText}>try again</Text>
        </Pressable>
      </View>
    );
  }

  return <Text style={[styles.empty, styles.emptyText]}>no projects yet.</Text>;
}

export default function Projects() {
  const { api, demo, setProject } = useApp();
  const [rows, setRows] = useState<ProjectRow[]>([]);
  const [load, setLoad] = useState(demo ? Load.Ready : Load.Loading);
  const [note, setNote] = useState('');
  const { columns } = useLayout();

  const fetchRows = useCallback(() => {
    const current = api();
    if (!current) {
      return;
    }

    setLoad(Load.Loading);
    listProjects(current).then(
      (found) => (setRows(found), setLoad(Load.Ready)),
      () => (setNote(deviceOnline() ? 'could not load projects.' : 'no network.'), setLoad(Load.Failed))
    );
  }, [api]);

  useEffect(() => {
    if (demo) {
      setRows(DEMO);
      setLoad(Load.Ready);
      return;
    }

    fetchRows();
  }, [demo, fetchRows]);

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
      ListEmptyComponent={<Empty load={load} note={note} retry={fetchRows} />}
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
  empty: { marginTop: 48 },
  emptyText: { color: brand.ink3, fontFamily: face.body, textAlign: 'center' },
  failed: { marginTop: 48, alignItems: 'center', gap: space.s3 },
  retry: { borderWidth: 1, borderColor: brand.line, borderRadius: radius.card, paddingVertical: space.s2, paddingHorizontal: space.s4 },
  retryText: { color: brand.accent, fontFamily: face.strong, fontSize: 15 }
});
