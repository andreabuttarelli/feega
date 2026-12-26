import { router } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Laptop } from 'lucide-react-native';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { deviceOnline } from '../../src/account';
import { useApp } from '../../src/app-state';
import { EmptyAction, Home, emptyActionOf, listProjects, noteOf, type ProjectRow } from '../../src/projects';
import { decide, type PhoneApp } from '../../src/cloud/apps';
import { lastAppOf, rememberApp } from '../../src/cloud/last-app';
import { afterList, afterSheet, type PickPorts } from '../../src/cloud/pick';
import { tapProject } from '../../src/cloud/tap';
import { persisted } from '../../src/persisted';
import { useBilling } from '../../src/purchases/billing';
import { HomeView, agoLine, gridRowsOf, homeViewOf, tintOf } from '../../src/state/home';
import { Tap, cardOfProject, machineOfProject, tapOf } from '../../src/state/project-cards';
import { CloudStep, cloudStepOf } from '../../src/start/cloud-step';
import type { Proposal, Thread } from '../../src/transport/types';
import { Column } from '../../src/layout';
import { TAP, color, face, radius, space, type } from '../../src/theme';
import { Centered } from '../../src/ui/Centered';
import { Lead } from '../../src/ui/kit/Header';
import { AccountPill } from '../../src/ui/AccountPill';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { Button, ButtonLook } from '../../src/ui/Button';
import { AppSheet } from '../../src/ui/AppSheet';
import { OwnComputerSheet } from '../../src/ui/OwnComputerSheet';
import { EdgeFade } from '../../src/ui/kit/EdgeFade';
import { PixelBox } from '../../src/ui/pixel/PixelBox';

enum Load {
  Loading = 'loading',
  Ready = 'ready',
  Failed = 'failed'
}

const DEVICE_ICON = 18;
const CARD_RATIO = 0.9;
const GREEN = '#34c759';
const DOT = 8;
const COLUMNS = 2;
const MARGIN = 18;
const BAR_CLEARANCE = 128;
const SCROLL_THROTTLE_MS = 16;
const COLUMN_GAP = 12;

const pairsOf = (rows: ProjectRow[]): ProjectRow[][] => rows.flatMap((_, at) => (at % COLUMNS === 0 ? [rows.slice(at, at + COLUMNS)] : []));
const TILE_FONT = 17;
const TILE_LEADING = 20;
const TILE_TRACK = -0.3;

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

function Card({ item, where, line, busy, onPress }: { item: ProjectRow; where: string; line: string; busy: boolean; onPress: () => void }) {
  const tint = tintOf(item.name);

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={item.name} style={({ pressed }) => [styles.card, pressed && styles.pressed]} onPress={onPress}>
      <View style={[styles.tile, { backgroundColor: tint.background }]}>
        <Text style={[styles.tileTitle, { color: tint.ink }]} numberOfLines={3}>{item.name}</Text>
        <View style={[styles.accent, { backgroundColor: tint.accent }]} />
        <View style={[styles.block, { backgroundColor: tint.block }]} />
        <View style={[styles.block, { backgroundColor: tint.block }]} />
        {busy ? <ActivityIndicator accessibilityLabel="reading apps" color={tint.ink} style={styles.busy} /> : null}
      </View>
      <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
      <Text style={styles.time} numberOfLines={1}>{where || line}</Text>
    </Pressable>
  );
}

function Art({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <View style={styles.art}>
      <PixelBox />
      <Text style={styles.artTitle}>{title}</Text>
      <Text style={styles.artLine}>{line}</Text>
      <View style={styles.artButtons}>{children}</View>
    </View>
  );
}

export default function Projects() {
  const { api, setProject, transport, linked } = useApp();
  const { view } = useBilling();
  const [pairing, setPairing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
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

  const [asking, setAsking] = useState<{ item: ProjectRow; apps: PhoneApp[]; last: string | null } | null>(null);
  const [reading, setReading] = useState<string | null>(null);

  const portsOf = (item: ProjectRow): PickPorts => ({
    enter: (app) => {
      tapProject(item.id, app);
      router.push({ pathname: '/editor', params: { name: item.name, project: item.id } });
    },
    ask: (apps, last) => setAsking({ item, apps, last })
  });

  const choose = async (item: ProjectRow) => {
    const current = api();
    if (reading) {
      return;
    }

    if (!current) {
      portsOf(item).enter();

      return;
    }

    setReading(item.id);
    const decided = await decide(current, item.id, await lastAppOf(persisted, item.id));
    setReading(null);
    afterList(decided, portsOf(item));
  };

  const closeSheet = (app: string | null) => {
    const item = asking?.item;
    setAsking(null);
    if (!item) {
      return;
    }

    if (app !== null) {
      void rememberApp(persisted, item.id, app);
    }
    afterSheet(app, portsOf(item));
  };

  const open = (item: ProjectRow) => {
    if (tapOf(item.name, listed) === Tap.Cloud) {
      void choose(item);

      return;
    }

    setProject(item.name);
    router.navigate('/');
  };

  const gridRows = gridRowsOf(rows, linked.some((link) => link.online));
  const shown = homeViewOf({ subscribed, count: gridRows.length });

  const actions = shown === HomeView.Locked ? [<AccountPill key="account" />] : [<DevicePill key="device" onPress={() => setPairing(true)} />, <AccountPill key="account" />];

  return (
    <Screen title="projects" lead={Lead.None} actions={actions} body={Body.Fixed}>
      <Centered width={Column.List}>
        {load === Load.Loading && rows.length === 0 ? (
          <ActivityIndicator accessibilityLabel="loading projects" color={color.primary} style={styles.loading} />
        ) : load === Load.Failed && rows.length === 0 ? (
          <View style={styles.failed}>
            <Text style={styles.artLine}>{note}</Text>
            {emptyActionOf(note) === EmptyAction.SignIn ? <Button label="Sign in" onPress={() => router.push('/login')} /> : <Button label="Try again" look={ButtonLook.Secondary} onPress={fetchRows} />}
          </View>
        ) : shown === HomeView.Grid ? (
          <View style={styles.grid}>
            <FlatList
              data={pairsOf(gridRows)}
              extraData={reading}
              keyExtractor={(pair) => pair[0].id}
              contentContainerStyle={styles.list}
              scrollEventThrottle={SCROLL_THROTTLE_MS}
              onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
              renderItem={({ item: pair }) => (
                <View style={styles.columns}>
                  {pair.map((item) => {
                      const card = cardOfProject(item, threads, proposals, machineOfProject(item.name, listed, linked));
                      const onComputer = item.where === Home.Computer;
                      const where = onComputer ? `on your ${card.where.split(' · ')[0] || 'computer'}` : '';

                      return <Card key={item.id} item={item} where={where} line={agoLine(item.activity, item.live)} busy={reading === item.id} onPress={() => open(item)} />;
                  })}
                  {pair.length < COLUMNS ? <View style={styles.card} /> : null}
                </View>
              )}
            />
            {scrolled ? <EdgeFade /> : null}
          </View>
        ) : shown === HomeView.Empty ? (
          <Art title="nothing here yet" line="Say what you want to make. Feego starts it for you.">
            <Button label="make something" onPress={() => router.navigate('/')} />
          </Art>
        ) : (
          <Art title={'your projects,\non your phone'} line="Feega Cloud keeps them on, even with your computer closed.">
            <Button label="get Feega Cloud" onPress={() => router.push('/paywall')} />
            <Button label="use your own device" look={ButtonLook.Secondary} onPress={() => setPairing(true)} />
          </Art>
        )}
      </Centered>
      {asking ? <AppSheet apps={asking.apps} last={asking.last} onPick={closeSheet} onClose={() => closeSheet(null)} /> : null}
      {pairing ? <OwnComputerSheet onClose={() => setPairing(false)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  busy: { position: 'absolute', top: space.s3, right: space.s3 },
  grid: { flex: 1 },
  list: { paddingHorizontal: MARGIN, paddingBottom: BAR_CLEARANCE, paddingTop: space.s2 },
  columns: { flexDirection: 'row', gap: COLUMN_GAP, marginBottom: space.s6 },
  card: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  tile: { width: '100%', aspectRatio: 1 / CARD_RATIO, borderRadius: radius.lg * 2, padding: space.s4, gap: space.s2, overflow: 'hidden', marginBottom: space.s3 },
  tileTitle: { fontFamily: face.strong, fontSize: TILE_FONT, lineHeight: TILE_LEADING, letterSpacing: TILE_TRACK },
  accent: { width: 56, height: 14, borderRadius: radius.lg, marginTop: space.s1 },
  block: { height: 26, borderRadius: radius.lg, opacity: 0.9 },
  name: { ...type.body, fontSize: TILE_FONT, fontFamily: face.strong },
  time: { ...type.label, color: color.text3 },
  device: { height: 36, flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.card, marginRight: space.s1 },
  deviceText: { ...type.label, color: color.text },
  green: { width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: GREEN },
  loading: { marginTop: space.s12 },
  failed: { marginTop: space.s12, paddingHorizontal: space.gutter, gap: space.s3 },
  art: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.gutter, paddingBottom: space.s8 },
  artTitle: { ...type.large, textAlign: 'center', marginTop: space.s4 },
  artLine: { ...type.body, color: color.text3, textAlign: 'center', marginTop: space.s3 },
  artButtons: { alignSelf: 'stretch', gap: space.s3, marginTop: space.s6 }
});
