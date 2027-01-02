import { router } from 'expo-router';
import { useContext, useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useApp } from '../app-state';
import { Home } from '../projects';
import { usePlanState } from '../start/use-plan-state';
import { CloudHome, HomeShows, LOADING_LIMIT_MS, NoChatsAction, PAUSE_BEFORE_MS, homeShows, isLoading, loadingLine, noChats } from '../state/no-chats';
import { PlanState } from '../state/plan-state';
import { color, space, type } from '../theme';
import { Button } from './Button';
import { FeegoFace } from './FeegoFace';
import { WaveRoom } from './HomeWave';
import { NoteShade } from './NoteShade';
import { PixelWave } from './pixel/PixelWave';
import { useProjects } from './use-projects';
import { WhereSheet } from './WhereSheet';

const FACE = 72;
const STAGE_WIDTH = 390;
const STAGE_HEIGHT = 330;
const STEPS_MS = [PAUSE_BEFORE_MS, LOADING_LIMIT_MS];

function useWaited(loading: boolean): number {
  const [waited, setWaited] = useState(0);

  useEffect(() => {
    if (!loading) {
      return;
    }

    const timers = STEPS_MS.map((ms) => setTimeout(() => setWaited(ms), ms));

    return () => (timers.forEach(clearTimeout), setWaited(0));
  }, [loading]);

  return waited;
}

export function HomeEmpty({ listed, onDrawn }: { listed: boolean; onDrawn: () => void }) {
  const { session, settled, linked, computer, reconnect } = useApp();
  const online = linked.some((link) => link.online);
  const loading = isLoading({ signedIn: session !== null, settled, listed, online, computer });
  const waited = useWaited(loading);
  const shows = homeShows(loading, waited);
  const [width, setWidth] = useState(useWindowDimensions().width);
  const stageWidth = Math.min(STAGE_WIDTH, width);
  const paid = usePlanState() === PlanState.On;
  const inCloud = useProjects().some((project) => project.where === Home.Cloud);
  const cloud = !paid ? CloudHome.Off : inCloud ? CloudHome.Ready : CloudHome.Empty;
  const { note, action } = noChats({ connected: linked.length > 0, online, cloud, computer, late: loading && shows === HomeShows.Told });
  const [choosing, setChoosing] = useState(false);

  const ACTIONS: Record<NoChatsAction, { label: string; run: () => void }> = {
    [NoChatsAction.ConnectComputer]: { label: 'Choose where Feega runs', run: () => setChoosing(true) },
    [NoChatsAction.StartChat]: { label: 'New chat', run: () => router.push('/thread/new') },
    [NoChatsAction.OpenProject]: { label: 'Open a project', run: () => router.push('/projects') },
    [NoChatsAction.TryAgain]: { label: 'Try again', run: reconnect }
  };

  const paint = useContext(WaveRoom);
  const stage = useRef<ComponentRef<typeof View>>(null);
  const place = () => stage.current?.measureInWindow((x, y, wide, tall) => paint?.({ x: x + wide / 2, y: y + tall / 2 }));

  useEffect(() => {
    shows === HomeShows.Loading && onDrawn();
  }, [shows, onDrawn]);

  useEffect(() => {
    if (shows !== HomeShows.Loading) {
      return;
    }

    return () => paint?.(null);
  }, [shows, paint]);

  if (shows === HomeShows.Nothing) {
    return null;
  }

  if (shows === HomeShows.Loading) {
    return (
      <View style={styles.loading} onLayout={(event) => (setWidth(event.nativeEvent.layout.width), place())} accessible accessibilityLabel={loadingLine(online)}>
        <View ref={stage} style={{ width: stageWidth, height: STAGE_HEIGHT }}>
          {paint ? null : <PixelWave stage={{ width: stageWidth, height: STAGE_HEIGHT, cx: stageWidth / 2, cy: STAGE_HEIGHT / 2 }} />}
        </View>
        <View style={styles.shaded}>
          {paint ? <NoteShade /> : null}
          <Text style={styles.note}>{loadingLine(online)}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.empty}>
      <FeegoFace size={FACE} />
      <Text style={styles.note}>{note}</Text>
      <Button label={ACTIONS[action].label} onPress={ACTIONS[action].run} />
      {choosing && <WhereSheet onClose={() => setChoosing(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s4, paddingVertical: space.s12 },
  shaded: { paddingHorizontal: space.s12, paddingVertical: space.s4 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s4, paddingHorizontal: space.s8, paddingVertical: space.s12 },
  note: { ...type.body, color: color.text2, textAlign: 'center' }
});
