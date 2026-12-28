import { router } from 'expo-router';
import { Laptop } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { deviceOnline } from '../account';
import { useApp } from '../app-state';
import { EmptyAction, Home, emptyActionOf, listProjects, noteOf, type ProjectRow } from '../projects';
import { useBilling } from '../purchases/billing';
import { HomeView, agoLine, gridRowsOf, homeViewOf, tintOf } from '../state/home';
import { cardOfProject, machineOfProject } from '../state/project-cards';
import { CloudStep, cloudStepOf } from '../start/cloud-step';
import type { Proposal, Thread } from '../transport/types';
import { TAP, color, face, radius, space, type } from '../theme';
import { Art } from './Art';
import { Button, ButtonLook } from './Button';
import { OwnComputerSheet } from './OwnComputerSheet';
import { useOpenProject } from './use-open-project';

enum Load {
  Loading = 'loading',
  Ready = 'ready',
  Failed = 'failed'
}

export enum ProjectsLayout {
  List = 'list',
  Grid = 'grid'
}

const DEVICE_ICON = 18;
const GREEN = '#34c759';
const DOT = 8;
const MARGIN = 18;
const BAR_CLEARANCE = 128;
const SQUARE = 44;
const INITIAL_FONT = 20;

export function DevicePill({ onPress }: { onPress: () => void }) {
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

function ProjectLine({ item, where, line, working, onPress, layout }: { item: ProjectRow; where: string; line: string; working: number; onPress: () => void; layout: ProjectsLayout }) {
  const tint = tintOf(item.name);

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={item.name} style={({ pressed }) => [styles.line, layout === ProjectsLayout.Grid && styles.tile, pressed && styles.pressed]} onPress={onPress}>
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

type Props = {
  layout?: ProjectsLayout;
  columns?: number;
  onSelectProject?: (name: string) => void;
  onPair?: () => void;
  onShown?: (view: HomeView) => void;
};

export function ProjectsPanel({ layout = ProjectsLayout.List, columns = 1, onSelectProject, onPair, onShown }: Props) {
  const { api, setProject, transport, linked } = useApp();
  const { view } = useBilling();
  const [pairing, setPairing] = useState(false);
  const subscribed = cloudStepOf(view) === CloudStep.Open;
  const [rows, setRows] = useState<ProjectRow[]>([]);
  const [load, setLoad] = useState(Load.Loading);
  const [note, setNote] = useState('');
  const [threads, setThreads] = useState<Thread[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const opener = useOpenProject();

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
  const gridRows = gridRowsOf(rows, linked.some((link) => link.online));
  const shown = homeViewOf({ subscribed, count: gridRows.length });

  useEffect(() => {
    onShown?.(shown);
  }, [shown, onShown]);

  const open = (item: ProjectRow) => {
    if (item.where === Home.Cloud) {
      opener.open(item);

      return;
    }

    setProject(item.name);
    if (onSelectProject) {
      onSelectProject(item.name);

      return;
    }

    router.navigate('/');
  };

  const askPair = () => (onPair ? onPair() : setPairing(true));
  const grid = layout === ProjectsLayout.Grid && columns > 1;
  const numColumns = grid ? columns : 1;

  return (
    <View style={styles.root}>
      {opener.sheet}
      {load === Load.Loading && rows.length === 0 ? (
        <ActivityIndicator accessibilityLabel="loading projects" color={color.primary} style={styles.loading} />
      ) : load === Load.Failed && rows.length === 0 ? (
        <View style={styles.failed}>
          <Text style={styles.artLine}>{note}</Text>
          {emptyActionOf(note) === EmptyAction.SignIn ? <Button label="Sign in" onPress={() => router.push('/login')} /> : <Button label="Try again" look={ButtonLook.Secondary} onPress={fetchRows} />}
        </View>
      ) : shown === HomeView.Grid ? (
        <FlatList
          key={`cols-${numColumns}`}
          data={gridRows}
          numColumns={numColumns}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, grid && styles.gridList]}
          columnWrapperStyle={grid ? styles.gridRow : undefined}
          ListHeaderComponent={
            grid ? (
              <View style={styles.gridHead}>
                <Text style={styles.gridTitle}>Projects</Text>
                <DevicePill onPress={askPair} />
              </View>
            ) : undefined
          }
          renderItem={({ item }) => {
            const card = cardOfProject(item, threads, proposals, machineOfProject(item.name, listed, linked));

            return (
              <ProjectLine
                item={item}
                where={item.where === Home.Computer ? 'on your computer' : 'in Cloud'}
                line={agoLine(item.activity, item.live)}
                working={card.working + card.waiting}
                onPress={() => open(item)}
                layout={grid ? ProjectsLayout.Grid : ProjectsLayout.List}
              />
            );
          }}
        />
      ) : shown === HomeView.Empty ? (
        <Art title="nothing here yet" line="Say what you want to make. Feega starts it for you.">
          <Button label="make something" onPress={() => router.push('/thread/new')} />
        </Art>
      ) : (
        <Art title={'your projects,\non your phone'} line="Feega Cloud keeps them on, even with your computer closed.">
          <Button label="get Feega Cloud" onPress={() => router.push('/paywall')} />
          <Button label="use your own device" look={ButtonLook.Secondary} onPress={askPair} />
        </Art>
      )}
      {pairing ? <OwnComputerSheet onClose={() => setPairing(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { paddingHorizontal: MARGIN, paddingBottom: BAR_CLEARANCE, paddingTop: space.s2 },
  gridList: { paddingHorizontal: space.s4, paddingBottom: space.s6, paddingTop: space.s3, gap: space.s3 },
  gridHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.s2 },
  gridTitle: { ...type.title, color: color.bright },
  gridRow: { gap: space.s3 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP + space.s4, paddingVertical: space.s2 },
  tile: { flex: 1, paddingHorizontal: space.s3, paddingVertical: space.s3, borderRadius: radius.lg, backgroundColor: color.card },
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
