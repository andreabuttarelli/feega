import { router, useLocalSearchParams } from 'expo-router';
import { Folder, GitBranch, Layers } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { SHELL_TOKENS } from '../../../../packages/desktop-ui/src/shell';
import { useApp } from '../../app-state';
import { chatOf, surfaceHost } from '../../editor/wide';
import { Column } from '../../layout';
import { Home } from '../../projects';
import { hostOfProject, repositoriesOf, type Repository } from '../../state/tablet-home';
import { countOf } from '../../swipes/count';
import { TAP, color, face, radius, space, type } from '../../theme';
import { ChatList, ListLook, RowGap, TIGHT_ROW } from '../ChatList';
import { useLayout } from '../Centered';
import { useDeck } from '../DeckProvider';
import { FeegoFace } from '../FeegoFace';
import { Edge, EdgeFade } from '../kit/EdgeFade';
import { AccountRow, SideBrand, SideRow } from '../Sidebar';
import { useThreads } from '../use-crew';
import { useOpenProject } from '../use-open-project';
import { useProjects } from '../use-projects';
import { wholeRows } from './fit';
import { ProjectChat } from './ProjectChat';
import { SwipesOverlay } from './SwipesOverlay';

const LIST_MIN = 340;
const FEEGO_SIZE = 150;
const DOT_GRID = 24;
const DOT_RADIUS = 1;
const DOT_OPACITY = 0.14;
const HEADLINE = 44;
const HEADLINE_TRACK = -0.03;
const REPOS_SHARE = '34%';
const LIST_FADE = 12;

function Dots() {
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id="start-dots" width={DOT_GRID} height={DOT_GRID} patternUnits="userSpaceOnUse">
          <Circle cx={DOT_GRID / 2} cy={DOT_GRID / 2} r={DOT_RADIUS} fill={SHELL_TOKENS.text} opacity={DOT_OPACITY} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#start-dots)" />
    </Svg>
  );
}

function Repositories({ rows, onPick }: { rows: Repository[]; onPick: (row: Repository) => void }) {
  if (rows.length === 0) {
    return null;
  }

  return (
    <View style={styles.repos}>
      <Text style={styles.label} accessibilityRole="header">GitHub repositories</Text>
      <ScrollView contentContainerStyle={styles.reposRows}>
        {rows.map((row) => (
          <SideRow key={row.repo} label={row.repo} Icon={GitBranch} onPress={() => onPick(row)} />
        ))}
      </ScrollView>
    </View>
  );
}

export function StartScreen() {
  const { linked } = useApp();
  const { chatWidth } = useLayout();
  const { top, bottom } = useSafeAreaInsets();
  const { waiting, visit } = useDeck();
  const projects = useProjects();
  const threads = useThreads();
  const cloud = useOpenProject();
  const asked = useLocalSearchParams<{ project?: string }>().project;
  const [swiping, setSwiping] = useState(false);
  const [started, setStarted] = useState<string | null>(null);
  const [listRoom, setListRoom] = useState(0);
  const listHeight = listRoom > 0 ? wholeRows(listRoom, TIGHT_ROW) : undefined;

  useEffect(() => {
    if (asked) {
      setStarted(asked);
      router.setParams({ project: undefined });
    }
  }, [asked]);

  const swipe = () => (visit(), setSwiping(true));

  const openChat = (id: string) => {
    const path = `/thread/${id}`;
    const host = surfaceHost(path, linked);
    if (!host) {
      router.push(path as never);

      return;
    }

    router.push({ pathname: '/editor', params: { host, open: chatOf(path) ?? '' } });
  };

  const openRepository = ({ project: row }: Repository) => {
    if (row.where === Home.Cloud) {
      cloud.open(row);

      return;
    }

    const host = hostOfProject(row.name, threads, linked);
    if (!host) {
      setStarted(row.name);

      return;
    }

    router.push({ pathname: '/editor', params: { host, where: row.name } });
  };

  return (
    <View style={[styles.root, { paddingTop: top + SHELL_TOKENS.gap, paddingBottom: bottom + SHELL_TOKENS.gap }]}>
      <View style={[styles.side, { width: Math.max(chatWidth, LIST_MIN) }]}>
        <SideBrand />
        <View style={styles.nav}>
          <SideRow label="swipes" Icon={Layers} count={waiting} onPress={swipe} />
          <SideRow label="projects" Icon={Folder} onPress={() => router.navigate('/projects')} />
        </View>
        <Text style={styles.label} accessibilityRole="header">Chats</Text>
        <View style={styles.fill} onLayout={(event) => setListRoom(event.nativeEvent.layout.height)}>
          <View style={listHeight ? { height: listHeight } : styles.fill}>
            <ChatList selected={null} onPick={openChat} look={ListLook.Home} ground={color.card} gap={RowGap.Tight} inset={0} />
            <EdgeFade edge={Edge.Bottom} ground={color.card} height={LIST_FADE} />
          </View>
        </View>
        <Repositories rows={repositoriesOf(projects)} onPick={openRepository} />
        <AccountRow />
      </View>
      {started ? (
        <ProjectChat key={started} project={started} onOpenChat={openChat} onNewIn={setStarted} onClose={() => setStarted(null)} />
      ) : (
        <View style={styles.stage}>
          <Dots />
          <FeegoFace size={FEEGO_SIZE} />
          <Text style={styles.headline} accessibilityRole="header">design in any project</Text>
          <Text style={styles.line}>open a chat, or pick a repository.</Text>
          {waiting > 0 ? (
            <Pressable style={styles.go} onPress={swipe} accessibilityRole="button">
              <Text style={styles.goText}>{countOf(waiting)}</Text>
            </Pressable>
          ) : null}
        </View>
      )}
      {cloud.sheet}
      {swiping ? <SwipesOverlay column={Column.Form} onClose={() => setSwiping(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', gap: SHELL_TOKENS.gap, paddingHorizontal: SHELL_TOKENS.gap, backgroundColor: SHELL_TOKENS.bg },
  fill: { flex: 1 },
  side: { borderRadius: SHELL_TOKENS.paneRadius, overflow: 'hidden', backgroundColor: color.card },
  nav: { paddingHorizontal: SHELL_TOKENS.pad },
  label: { ...type.label, color: SHELL_TOKENS.text3, paddingHorizontal: space.gutter, paddingTop: space.s4, paddingBottom: space.s2 },
  repos: { maxHeight: REPOS_SHARE, borderTopWidth: 1, borderTopColor: color.divider },
  reposRows: { paddingHorizontal: SHELL_TOKENS.pad },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s4, padding: space.s6, borderRadius: SHELL_TOKENS.paneRadius, overflow: 'hidden', backgroundColor: SHELL_TOKENS.stage },
  headline: { color: SHELL_TOKENS.text, fontFamily: face.strong, fontSize: HEADLINE, letterSpacing: HEADLINE * HEADLINE_TRACK, textAlign: 'center' },
  line: { ...type.body, color: SHELL_TOKENS.text2, textAlign: 'center' },
  go: { minHeight: TAP, justifyContent: 'center', marginTop: space.s4, paddingHorizontal: space.s6, borderRadius: radius.full, backgroundColor: SHELL_TOKENS.warm },
  goText: { ...type.label, color: color.primaryInk }
});
