import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { deviceOnline } from '../../src/account';
import { useApp } from '../../src/app-state';
import { Home, homeOf, listProjects, noteOf, type ProjectRow } from '../../src/projects';
import { Column } from '../../src/layout';
import { color, face, radius, space, type } from '../../src/theme';
import { Centered } from '../../src/ui/Centered';
import { Lead } from '../../src/ui/kit/Header';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { Button, ButtonLook } from '../../src/ui/Button';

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
      <View style={styles.empty}>
        <Text style={styles.emptyText}>{note}</Text>
        <Button label="Try again" look={ButtonLook.Secondary} onPress={retry} />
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

  const fetchRows = useCallback(() => {
    setLoad(Load.Loading);
    listProjects(api()).then(
      (found) => (setRows(found), setLoad(Load.Ready)),
      (error: Error) => (setNote(noteOf(error, deviceOnline())), setLoad(Load.Failed))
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
    <Screen title="projects" lead={Lead.None} body={Body.Fixed}>
      <Centered width={Column.List}>
        <FlatList
          data={rows}
          keyExtractor={(row) => row.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Empty load={load} note={note} retry={fetchRows} />}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={item.name} style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={() => open(item.name)}>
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
    </Screen>
  );
}

const LIVE_DOT = 8;

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.gutter, paddingBottom: space.s8 },
  row: { paddingVertical: space.s3, gap: space.s1, minHeight: 72 },
  pressed: { backgroundColor: color.card },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: color.divider },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  name: { ...type.body, fontFamily: face.strong, flexShrink: 1 },
  live: { width: LIVE_DOT, height: LIVE_DOT, borderRadius: radius.full, backgroundColor: color.online },
  meta: { ...type.small, color: color.text2 },
  where: { ...type.small, color: color.text3 },
  empty: { marginTop: space.s12, alignItems: 'flex-start', gap: space.s3 },
  emptyText: { ...type.body, color: color.text3 }
});
