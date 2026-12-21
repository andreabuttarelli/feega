import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { deviceOnline } from '../../src/account';
import { useApp } from '../../src/app-state';
import { Home, homeOf, listProjects, type ProjectRow } from '../../src/projects';
import { Column } from '../../src/layout';
import { color, face, radius, space } from '../../src/theme';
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

const WHERE_LABEL: Record<Home, string> = { [Home.Computer]: 'Your computer', [Home.Cloud]: 'Feega Cloud' };

function Empty({ load, note, retry }: { load: Load; note: string; retry: () => void }) {
  if (load === Load.Loading) {
    return <ActivityIndicator accessibilityLabel="loading projects" color={color.primary} style={styles.empty} />;
  }

  if (load === Load.Failed) {
    return (
      <View style={styles.failed}>
        <Text style={styles.emptyText}>{note}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="try again" style={styles.retry} onPress={retry}>
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return <Text style={[styles.empty, styles.emptyText]}>No projects yet.</Text>;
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
      () => (setNote(deviceOnline() ? 'Could not load projects.' : 'No network.'), setLoad(Load.Failed))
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
          <Text style={styles.where}>{WHERE_LABEL[item.where]}</Text>
        </Pressable>
      )}
    />
    </Centered>
  );
}

const styles = StyleSheet.create({
  list: { padding: space.s4, gap: space.s3 },
  wrap: { gap: space.s3 },
  card: { flex: 1, backgroundColor: color.card, borderRadius: radius.group, paddingVertical: space.s3, paddingHorizontal: 14, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  name: { color: color.text, fontFamily: face.strong, fontSize: 15, flexShrink: 1 },
  live: { width: 7, height: 7, borderRadius: 4, backgroundColor: color.online },
  meta: { color: color.text2, fontFamily: face.body, fontSize: 12 },
  where: { color: color.text3, fontFamily: face.body, fontSize: 12 },
  empty: { marginTop: 48 },
  emptyText: { color: color.text3, fontFamily: face.body, textAlign: 'center' },
  failed: { marginTop: 48, alignItems: 'center', gap: space.s3 },
  retry: { backgroundColor: color.card, borderRadius: radius.lg, paddingVertical: space.s2, paddingHorizontal: space.s4 },
  retryText: { color: color.text, fontFamily: face.strong, fontSize: 15 }
});
