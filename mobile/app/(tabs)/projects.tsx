import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Folder, Plus } from 'lucide-react-native';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LOGO_PATHS, type Logo } from '../../../packages/desktop-ui/src/logos';
import { deviceOnline } from '../../src/account';
import { useApp } from '../../src/app-state';
import { EmptyAction, Home, emptyActionOf, listProjects, noteOf, type ProjectRow } from '../../src/projects';
import { useOpenCloud } from '../../src/cloud/use-open';
import { Tap, cardOfProject, machineOfProject, statusLine, tapOf } from '../../src/state/project-cards';
import type { Proposal, Thread } from '../../src/transport/types';
import { Column } from '../../src/layout';
import { MONO, TAP, color, face, radius, space, type } from '../../src/theme';
import { Centered } from '../../src/ui/Centered';
import { Lead } from '../../src/ui/kit/Header';
import { AccountPill } from '../../src/ui/AccountPill';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { Button, ButtonLook } from '../../src/ui/Button';

enum Load {
  Loading = 'loading',
  Ready = 'ready',
  Failed = 'failed'
}

const TILE = 40;
const GLYPH = 18;
const LOGO_VIEW = 24;

const LOGO_OF: Record<string, Logo> = { svelte: 'Svelte', next: 'Next', react: 'React', vue: 'Vue', nuxt: 'Nuxt', astro: 'Astro', angular: 'Angular', vite: 'Vite', solid: 'Solid' };

function Glyph({ framework }: { framework: string | null }) {
  const logo = LOGO_OF[(framework ?? '').toLowerCase()];

  if (!logo) {
    return <Folder size={GLYPH} color={color.text2} />;
  }

  return (
    <Svg width={GLYPH} height={GLYPH} viewBox={`0 0 ${LOGO_VIEW} ${LOGO_VIEW}`}>
      <Path d={LOGO_PATHS[logo]} fill={color.text2} />
    </Svg>
  );
}

function Tile({ framework }: { framework: string | null }) {
  return (
    <View style={styles.tile}>
      <Glyph framework={framework} />
    </View>
  );
}

function Empty({ load, note, retry }: { load: Load; note: string; retry: () => void }) {
  if (load === Load.Loading) {
    return <ActivityIndicator accessibilityLabel="loading projects" color={color.primary} style={styles.empty} />;
  }

  if (load === Load.Failed && emptyActionOf(note) === EmptyAction.SignIn) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>{note}</Text>
        <Button label="Sign in" onPress={() => router.push('/login')} />
        <Button label="Use your own computer" look={ButtonLook.Secondary} onPress={() => router.push('/connect')} />
      </View>
    );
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
  const { api, setProject, transport, linked } = useApp();
  const [rows, setRows] = useState<ProjectRow[]>([]);
  const [load, setLoad] = useState(Load.Loading);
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
    fetchRows();
  }, [fetchRows]);

  useEffect(() => {
    transport.listThreads().then(setThreads, () => undefined);
    transport.proposals().then(setProposals, () => undefined);
  }, [transport]);

  const listed = [...threads, ...proposals];

  const cloud = useOpenCloud();

  const open = (item: ProjectRow) => {
    if (tapOf(item.name, listed) === Tap.Cloud) {
      void cloud.open(item);

      return;
    }

    setProject(item.name);
    router.navigate('/');
  };

  return (
    <Screen title="projects" lead={Lead.None} actions={[<AccountPill key="account" />]} body={Body.Fixed}>
      <Centered width={Column.List}>
        <FlatList
          data={rows}
          extraData={cloud.line}
          keyExtractor={(row) => row.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Empty load={load} note={note} retry={fetchRows} />}
          ListFooterComponent={
            <Pressable accessibilityRole="button" accessibilityLabel="Connect Cloud or a computer" style={({ pressed }) => [styles.add, pressed && styles.pressed]} onPress={() => router.push('/connect')}>
              <View style={styles.tile}>
                <Plus size={20} color={color.text2} />
              </View>
              <Text style={styles.addText}>Connect Cloud or a computer</Text>
            </Pressable>
          }
          renderItem={({ item }) => {
            const card = cardOfProject(item, threads, proposals, machineOfProject(item.name, listed, linked));

            return (
              <Pressable accessibilityRole="button" accessibilityLabel={item.name} style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={() => open(item)}>
                <Tile framework={item.framework} />
                <View style={styles.body}>
                  <View style={styles.top}>
                    <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
                    {item.live ? <View style={styles.live} /> : null}
                    <Text style={styles.time}>{card.time}</Text>
                  </View>
                  <Text style={card.working > 0 || cloud.line?.id === item.id ? styles.busy : styles.status} numberOfLines={2}>{cloud.line?.id === item.id && cloud.line.line ? cloud.line.line : statusLine(card)}</Text>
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
  tile: { width: TILE, height: TILE, borderRadius: radius.sm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: color.input },
  body: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  name: { ...type.body, fontFamily: face.strong, flexShrink: 1 },
  live: { width: LIVE_DOT, height: LIVE_DOT, borderRadius: radius.full, backgroundColor: color.accent },
  time: { ...type.small, color: color.text3, marginLeft: 'auto' },
  status: { ...type.body, color: color.text2 },
  busy: { ...type.body, color: color.statusInk },
  meta: { ...type.small, color: color.text3 },
  add: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP + space.s8 },
  addText: { ...type.body, color: color.text2 },
  empty: { marginTop: space.s12, alignItems: 'flex-start', gap: space.s3 },
  emptyText: { ...type.body, color: color.text3 }
});
