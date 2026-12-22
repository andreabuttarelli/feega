import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react-native';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { deviceOnline } from '../../src/account';
import { useApp } from '../../src/app-state';
import { Home, homeOf, listProjects, noteOf, type ProjectRow } from '../../src/projects';
import { cardOfProject, statusLine } from '../../src/state/project-cards';
import type { Proposal, Thread } from '../../src/transport/types';
import { Column } from '../../src/layout';
import { MONO, TAP, color, face, radius, space, type } from '../../src/theme';
import { PageFrame } from '../../src/ui/PageFrame';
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

const TILE = 40;
const PAGE_WIDTH = 1280;
const INITIALS = 2;

function Tile({ url, framework }: { url: string | null; framework: string | null }) {
  if (url) {
    return (
      <View style={[styles.tile, styles.page]} pointerEvents="none">
        <View style={{ width: PAGE_WIDTH, height: PAGE_WIDTH, transform: [{ scale: TILE / PAGE_WIDTH }], transformOrigin: 'top left' }}>
          <PageFrame url={url} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.tile}>
      <Text style={styles.initials}>{(framework ?? '</>').slice(0, INITIALS)}</Text>
    </View>
  );
}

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
  const { api, demo, setProject, transport, linked } = useApp();
  const [rows, setRows] = useState<ProjectRow[]>([]);
  const [load, setLoad] = useState(demo ? Load.Ready : Load.Loading);
  const [note, setNote] = useState('');
  const [threads, setThreads] = useState<Thread[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);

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

  useEffect(() => {
    transport.listThreads().then(setThreads, () => undefined);
    transport.proposals().then(setProposals, () => undefined);
  }, [transport]);

  const machine = linked[0] ? { label: linked[0].label, online: linked.some((link) => link.online) } : null;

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
          ListFooterComponent={
            <Pressable accessibilityRole="button" accessibilityLabel="Add a computer" style={({ pressed }) => [styles.add, pressed && styles.pressed]} onPress={() => router.push('/connect')}>
              <View style={styles.tile}>
                <Plus size={20} color={color.text2} />
              </View>
              <Text style={styles.addText}>Add a computer</Text>
            </Pressable>
          }
          renderItem={({ item }) => {
            const card = cardOfProject(item, threads, proposals, machine);

            return (
              <Pressable accessibilityRole="button" accessibilityLabel={item.name} style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={() => open(item.name)}>
                <Tile url={card.thumb} framework={item.framework} />
                <View style={styles.body}>
                  <View style={styles.top}>
                    <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
                    {item.live ? <View style={styles.live} /> : null}
                    <Text style={styles.time}>{card.time}</Text>
                  </View>
                  <Text style={card.working > 0 ? styles.busy : styles.status} numberOfLines={1}>{statusLine(card)}</Text>
                  <Text style={styles.meta} numberOfLines={1}>{[item.framework, card.where].filter(Boolean).join(' · ')}</Text>
                </View>
              </Pressable>
            );
          }}
        />
      </Centered>
    </Screen>
  );
}

const LIVE_DOT = 8;

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.gutter, paddingBottom: space.s8 },
  row: { flexDirection: 'row', gap: space.s3, paddingVertical: space.s3, minHeight: TAP + space.s8 },
  pressed: { backgroundColor: color.card },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: color.divider },
  tile: { width: TILE, height: TILE, borderRadius: radius.sm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: color.input },
  page: { alignItems: 'flex-start', justifyContent: 'flex-start' },
  initials: { ...type.label, fontFamily: MONO, color: color.text2, textTransform: 'uppercase' },
  body: { flex: 1, gap: space.s1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  name: { ...type.body, fontFamily: face.strong, flexShrink: 1 },
  live: { width: LIVE_DOT, height: LIVE_DOT, borderRadius: radius.full, backgroundColor: color.online },
  time: { ...type.small, color: color.text3, marginLeft: 'auto' },
  status: { ...type.body, color: color.text2 },
  busy: { ...type.body, color: color.orange },
  meta: { ...type.mono, color: color.text3 },
  add: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP + space.s8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.divider },
  addText: { ...type.body, color: color.text2 },
  empty: { marginTop: space.s12, alignItems: 'flex-start', gap: space.s3 },
  emptyText: { ...type.body, color: color.text3 }
});
