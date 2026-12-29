import { router } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Laptop } from 'lucide-react-native';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { deviceOnline } from '../../src/account';
import { useApp } from '../../src/app-state';
import { useEnterEditor } from '../../src/editor/use-enter-editor';
import { EmptyAction, Home, emptyActionOf, listProjects, noteOf, type ProjectRow } from '../../src/projects';
import { useBilling } from '../../src/purchases/billing';
import { HomeView, agoLine, gridRowsOf, homeViewOf, tintOf } from '../../src/state/home';
import { cardOfProject, machineOfProject } from '../../src/state/project-cards';
import { TABLET_HOME, hostOfProject } from '../../src/state/tablet-home';
import { CloudStep, cloudStepOf } from '../../src/start/cloud-step';
import type { Proposal, Thread } from '../../src/transport/types';
import { Column, Nav } from '../../src/layout';
import { TAP, color, face, radius, space, type } from '../../src/theme';
import { Centered, useLayout } from '../../src/ui/Centered';
import { Lead } from '../../src/ui/kit/Header';
import { Art } from '../../src/ui/Art';
import { AccountPill } from '../../src/ui/AccountPill';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { useOpenProject } from '../../src/ui/use-open-project';
import { Button, ButtonLook } from '../../src/ui/Button';
import { OwnComputerSheet } from '../../src/ui/OwnComputerSheet';

enum Load {
  Loading = 'loading',
  Ready = 'ready',
  Failed = 'failed'
}

const DEVICE_ICON = 18;
const GREEN = '#34c759';
const DOT = 8;
const MARGIN = 18;
const BAR_CLEARANCE = 128;
const SQUARE = 44;
const INITIAL_FONT = 20;

function DevicePill({ onPress }: { onPress: () => void }) {
  const { linked } = useApp();
  const online = linked.some((link) => link.online);

  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Own device" onPress={onPress} style={({ pressed }) => [styles.device, pressed && styles.pressed]}>
      <Laptop size={DEVICE_ICON} color={color.text} />
      <Text style={styles.deviceText}>own device</Text>
      {online ? <View style={styles.green} /> : null}
    </Pressable>
  );
}

function ProjectLine({ item, where, line, working, onPress }: { item: ProjectRow; where: string; line: string; working: number; onPress: () => void }) {
  const tint = tintOf(item.name);

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={item.name} style={({ pressed }) => [styles.line, pressed && styles.pressed]} onPress={onPress}>
      <View style={[styles.square, { backgroundColor: tint.background }]}>
        <Text style={[styles.initial, { color: tint.ink }]}>{item.name.charAt(0).toLowerCase()}</Text>
      </View>
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.time} numberOfLines={1}>{where} · {line}</Text>
      </View>
      {working > 0 ? (
        <View style={styles.count} accessibilityLabel={`${working} chats working or waiting`}>
          <Text style={styles.countText}>{working}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function Projects() {
  const { api, setProject, transport, linked } = useApp();
  const { view } = useBilling();
  const { nav } = useLayout();
  const enterEditor = useEnterEditor();
  const [pairing, setPairing] = useState(false);
  const subscribed = cloudStepOf(view) === CloudStep.Open;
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

  const opener = useOpenProject();

  const open = (item: ProjectRow) => {
    if (item.where === Home.Cloud) {
      opener.open(item);

      return;
    }

    if (TABLET_HOME && nav === Nav.Sidebar) {
      openOnTablet(item.name);

      return;
    }

    setProject(item.name);
    router.navigate('/');
  };

  const openOnTablet = (name: string) => {
    const host = hostOfProject(name, threads, linked);
    if (!host) {
      router.navigate({ pathname: '/', params: { project: name } });

      return;
    }

    enterEditor({ host, where: name });
  };

  const gridRows = gridRowsOf(rows, linked.some((link) => link.online));
  const shown = homeViewOf({ subscribed, count: gridRows.length });

  const actions = shown === HomeView.Locked ? [<AccountPill key="account" />] : [<DevicePill key="device" onPress={() => setPairing(true)} />, <AccountPill key="account" />];

  return (
    <Screen title="projects" lead={Lead.Back} actions={actions} body={Body.Fixed} column={Column.List}>
      {opener.sheet}
      <Centered width={Column.List}>
        {load === Load.Loading && rows.length === 0 ? (
          <ActivityIndicator accessibilityLabel="loading projects" color={color.primary} style={styles.loading} />
        ) : load === Load.Failed && rows.length === 0 ? (
          <View style={styles.failed}>
            <Text style={styles.artLine}>{note}</Text>
            {emptyActionOf(note) === EmptyAction.SignIn ? <Button label="Sign in" onPress={() => router.push('/login')} /> : <Button label="Try again" look={ButtonLook.Secondary} onPress={fetchRows} />}
          </View>
        ) : shown === HomeView.Grid ? (
          <FlatList
            data={gridRows}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => {
              const card = cardOfProject(item, threads, proposals, machineOfProject(item.name, listed, linked));

              return <ProjectLine item={item} where={item.where === Home.Computer ? 'on your computer' : 'in Cloud'} line={agoLine(item.activity, item.live)} working={card.working + card.waiting} onPress={() => open(item)} />;
            }}
          />
        ) : shown === HomeView.Empty ? (
          <Art title="nothing here yet" line="Say what you want to make. Feega starts it for you.">
            <Button label="make something" onPress={() => router.push('/thread/new')} />
          </Art>
        ) : (
          <Art title={'your projects,\non your phone'} line="Feega Cloud keeps them on, even with your computer closed.">
            <Button label="get Feega Cloud" onPress={() => router.push('/paywall')} />
            <Button label="use your own device" look={ButtonLook.Secondary} onPress={() => setPairing(true)} />
          </Art>
        )}
      </Centered>
      {pairing ? <OwnComputerSheet onClose={() => setPairing(false)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: MARGIN, paddingBottom: BAR_CLEARANCE, paddingTop: space.s2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP + space.s4, paddingVertical: space.s2 },
  pressed: { opacity: 0.7 },
  square: { width: SQUARE, height: SQUARE, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: face.strong, fontSize: INITIAL_FONT },
  text: { flex: 1, minWidth: 0 },
  name: { ...type.body, fontFamily: face.strong },
  time: { ...type.small, color: color.text3 },
  count: { minWidth: space.s6, height: space.s6, paddingHorizontal: space.s2, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color.card },
  countText: { ...type.label, color: color.statusInk },
  device: { height: 36, flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.card, marginRight: space.s1 },
  deviceText: { ...type.label, color: color.text },
  green: { width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: GREEN },
  loading: { marginTop: space.s12 },
  failed: { marginTop: space.s12, paddingHorizontal: space.gutter, gap: space.s3 },
  artLine: { ...type.body, color: color.text3, textAlign: 'center', marginTop: space.s3 }
});
