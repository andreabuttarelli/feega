import { Check, Clock, Folder, Layers, Maximize2, RotateCw, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SHELL_TOKENS } from '../../../packages/desktop-ui/src/shell';
import { Decision } from '../../../packages/swipe-model/src';
import { openPage } from '../state/open-page';
import { windowOf } from '../state/file-window';
import { pageHtml } from '../state/safe-html';
import { ArtifactTabShape, ViewTabKind, type ViewTab } from '../state/view-tabs';
import { useTransport } from '../transport/context';
import { ProposalState, Verdict, type Pictures, type Proposal } from '../transport/types';
import { MONO, TAP, color, face, font, leading, radius, space, type } from '../theme';
import { useLayout } from './Centered';
import { useDeck } from './DeckProvider';
import { DeckView } from './DeckView';
import { Markdown } from './Markdown';
import { PageFrame } from './PageFrame';
import { ProjectsLayout, ProjectsPanel } from './ProjectsPanel';
import { SafeFrame } from './SafeFrame';
import type { CardHandle } from './SwipeCard';
import { Load, useFile } from './use-file';
import { useViewTabs } from './ViewTabsProvider';

enum Side {
  Before = 'before',
  After = 'after'
}

const ICON = 16;
const FIRST_LINE = 1;
const MIN_TO_DEFER = 2;

const SETTLED_LABEL: Record<ProposalState, string> = {
  [ProposalState.Ready]: '',
  [ProposalState.Accepted]: 'Accepted',
  [ProposalState.Discarded]: 'Discarded',
  [ProposalState.Redoing]: 'Asked for another version'
};

function PagePane({ tab }: { tab: Extract<ViewTab, { kind: ViewTabKind.Page }> }) {
  const [reload, setReload] = useState(0);

  return (
    <View style={styles.pane}>
      <View style={styles.head}>
        <Text style={styles.route} numberOfLines={1}>{tab.route || tab.title}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Reload page" onPress={() => setReload((n) => n + 1)} style={styles.iconBtn}>
          <RotateCw size={ICON} color={SHELL_TOKENS.text2} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Open full screen" onPress={() => openPage({ url: tab.url, title: tab.title })} style={styles.iconBtn}>
          <Maximize2 size={ICON} color={SHELL_TOKENS.text2} />
        </Pressable>
      </View>
      <View style={styles.frame}>
        <PageFrame key={`${tab.url}:${reload}`} url={tab.url} />
      </View>
    </View>
  );
}

function ProposalPane({ proposal }: { proposal: Proposal }) {
  const transport = useTransport();
  const [side, setSide] = useState<Side>(Side.After);
  const [state, setState] = useState<ProposalState>(proposal.state);
  const [pictures, setPictures] = useState<Pictures | null>(null);

  useEffect(() => {
    setState(proposal.state);
    setSide(Side.After);
    setPictures(null);
    if (proposal.afterUrl) {
      return;
    }

    let alive = true;
    void transport.pictures(proposal.id).then((found) => alive && setPictures(found), () => undefined);

    return () => {
      alive = false;
    };
  }, [proposal.id, proposal.state, proposal.afterUrl, transport]);

  const decide = (verdict: Verdict, next: ProposalState) => {
    setState(next);
    void transport.decide(proposal.id, verdict);
  };

  const url = side === Side.Before ? proposal.beforeUrl : proposal.afterUrl;
  const picture = pictures ? (side === Side.Before ? pictures.before : pictures.after) : null;

  return (
    <View style={styles.pane}>
      <View style={styles.head}>
        <View style={styles.meta}>
          <Text style={styles.title} numberOfLines={1}>{proposal.title}</Text>
          <Text style={styles.route} numberOfLines={1}>{proposal.agent} · {proposal.route} · {proposal.files} {proposal.files === 1 ? 'file' : 'files'}</Text>
        </View>
        <View style={styles.segment}>
          <Pressable accessibilityRole="button" onPress={() => setSide(Side.Before)} style={[styles.segBtn, side === Side.Before && styles.segOn]}>
            <Text style={[styles.segText, side === Side.Before && styles.segTextOn]}>Before</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setSide(Side.After)} style={[styles.segBtn, side === Side.After && styles.segOn]}>
            <Text style={[styles.segText, side === Side.After && styles.segTextOn]}>After</Text>
          </Pressable>
        </View>
        {state === ProposalState.Ready ? (
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Reject" onPress={() => decide(Verdict.Discard, ProposalState.Discarded)} style={styles.rejectBtn}>
              <X size={ICON} color={SHELL_TOKENS.text2} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Apply changes" onPress={() => decide(Verdict.Accept, ProposalState.Accepted)} style={styles.applyBtn}>
              <Check size={ICON} color="#ffffff" />
              <Text style={styles.applyText}>Apply</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.settled}>{SETTLED_LABEL[state]}</Text>
        )}
      </View>
      <View style={styles.frame}>
        {url ? (
          <PageFrame url={url} />
        ) : picture && 'uri' in picture ? (
          <Image source={{ uri: picture.uri }} style={styles.picture} resizeMode="contain" />
        ) : picture && 'reason' in picture ? (
          <View style={styles.empty}>
            <Text style={styles.note}>{picture.reason}</Text>
          </View>
        ) : (
          <View style={styles.empty}>
            <ActivityIndicator color={SHELL_TOKENS.text3} />
          </View>
        )}
      </View>
    </View>
  );
}

function FilePane({ tab }: { tab: Extract<ViewTab, { kind: ViewTabKind.File }> }) {
  const transport = useTransport();
  const line = tab.line || FIRST_LINE;
  const { loaded, retry } = useFile(tab.chat, tab.path, line);
  const shown = useMemo(() => (loaded.load === Load.Shown ? windowOf(loaded.view.data, line) : null), [loaded, line]);

  return (
    <View style={styles.pane}>
      <View style={styles.head}>
        <Text style={styles.monoPath} numberOfLines={1}>{tab.path}{line > FIRST_LINE ? `:${line}` : ''}</Text>
        {!(loaded.load === Load.Failed && loaded.private) ? (
          <Pressable accessibilityRole="button" onPress={() => void transport.showOnComputer(tab.chat, tab.path, line)} style={styles.pillBtn}>
            <Text style={styles.pillBtnText}>Show on computer</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {loaded.load === Load.Loading ? <ActivityIndicator color={SHELL_TOKENS.text3} /> : null}
        {loaded.load === Load.Failed ? (
          <View style={styles.empty}>
            <Text style={styles.note}>{loaded.reason}</Text>
            {!loaded.private ? (
              <Pressable accessibilityRole="button" onPress={retry} style={styles.pillBtn}>
                <Text style={styles.pillBtnText}>Try again</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {shown ? (
          <View style={styles.code}>
            {shown.above > 0 ? <Text style={styles.gap}>{`${shown.above} lines above`}</Text> : null}
            {shown.lines.map((one) => (
              <View key={one.n} style={[styles.codeLine, one.n === line && styles.codeHit]}>
                <Text style={styles.lineNum}>{one.n}</Text>
                <Text style={styles.lineText} selectable>{one.text === '' ? ' ' : one.text}</Text>
              </View>
            ))}
            {shown.below > 0 ? <Text style={styles.gap}>{`${shown.below} lines below`}</Text> : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function ArtifactPane({ tab }: { tab: Extract<ViewTab, { kind: ViewTabKind.Artifact }> }) {
  const transport = useTransport();
  const { loaded } = useFile(tab.chat, tab.path);

  return (
    <View style={styles.pane}>
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={1}>{tab.title}</Text>
        <Pressable accessibilityRole="button" onPress={() => void transport.showOnComputer(tab.chat, tab.path)} style={styles.pillBtn}>
          <Text style={styles.pillBtnText}>Open on computer</Text>
        </Pressable>
      </View>
      {loaded.load === Load.Loading ? (
        <View style={styles.empty}>
          <ActivityIndicator color={SHELL_TOKENS.text3} />
        </View>
      ) : loaded.load === Load.Failed ? (
        <View style={styles.empty}>
          <Text style={styles.note}>{loaded.reason}</Text>
        </View>
      ) : tab.shape === ArtifactTabShape.Page ? (
        <View style={styles.frame}>
          <SafeFrame html={pageHtml(loaded.view.data)} label={tab.title} />
        </View>
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <Markdown source={loaded.view.data} />
        </ScrollView>
      )}
    </View>
  );
}

function SwipesPane() {
  const { top, behind } = useDeck();
  const card = useRef<CardHandle>(null);

  return (
    <View style={styles.pane}>
      <View style={styles.head}>
        <Text style={styles.title}>Swipes</Text>
        {top ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Later"
            onPress={() => card.current?.fling(Decision.Later)}
            style={styles.iconBtn}
          >
            <Clock size={ICON} color={behind.length < MIN_TO_DEFER - 1 ? SHELL_TOKENS.text3 : SHELL_TOKENS.text} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.frame}>
        <DeckView card={card} />
      </View>
    </View>
  );
}

export function ViewStage({ onPickProject }: { onPickProject: () => void }) {
  const { activeTab, openKind } = useViewTabs();
  const { waiting } = useDeck();
  const { columns } = useLayout();

  return (
    <View style={styles.stage}>
      {activeTab === null ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Views</Text>
          <Text style={styles.note}>Pages, proposals, files and projects open here as tabs beside your chat.</Text>
          <View style={styles.emptyActions}>
            <Pressable accessibilityRole="button" onPress={() => openKind(ViewTabKind.Projects)} style={styles.pillBtn}>
              <Folder size={ICON} color={SHELL_TOKENS.text} />
              <Text style={styles.pillBtnText}>Projects</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => openKind(ViewTabKind.Swipes)} style={styles.pillBtn}>
              <Layers size={ICON} color={SHELL_TOKENS.text} />
              <Text style={styles.pillBtnText}>{waiting > 0 ? `Swipes (${waiting})` : 'Swipes'}</Text>
            </Pressable>
          </View>
        </View>
      ) : activeTab.kind === ViewTabKind.Page ? (
        <PagePane tab={activeTab} />
      ) : activeTab.kind === ViewTabKind.Proposal ? (
        <ProposalPane proposal={activeTab.proposal} />
      ) : activeTab.kind === ViewTabKind.File ? (
        <FilePane tab={activeTab} />
      ) : activeTab.kind === ViewTabKind.Artifact ? (
        <ArtifactPane tab={activeTab} />
      ) : activeTab.kind === ViewTabKind.Swipes ? (
        <SwipesPane />
      ) : (
        <ProjectsPanel layout={ProjectsLayout.Grid} columns={Math.max(2, columns - 1)} onSelectProject={onPickProject} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, borderRadius: SHELL_TOKENS.paneRadius, backgroundColor: SHELL_TOKENS.stage, overflow: 'hidden' },
  pane: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: SHELL_TOKENS.headHeight, paddingHorizontal: space.s4, backgroundColor: SHELL_TOKENS.card },
  meta: { flex: 1, minWidth: 0 },
  title: { flexShrink: 1, color: SHELL_TOKENS.text, fontFamily: face.strong, fontSize: font.body },
  route: { flex: 1, color: SHELL_TOKENS.text3, fontFamily: face.body, fontSize: font.small },
  monoPath: { flex: 1, color: SHELL_TOKENS.text2, fontFamily: MONO, fontSize: font.small },
  frame: { flex: 1, backgroundColor: SHELL_TOKENS.stage },
  picture: { flex: 1, width: '100%', height: '100%', backgroundColor: color.black },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  segment: { flexDirection: 'row', padding: 2, borderRadius: radius.full, backgroundColor: SHELL_TOKENS.panel },
  segBtn: { height: 32, paddingHorizontal: space.s3, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: SHELL_TOKENS.hover },
  segText: { color: SHELL_TOKENS.text3, fontFamily: face.body, fontSize: font.small },
  segTextOn: { color: SHELL_TOKENS.text, fontFamily: face.strong },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  rejectBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: SHELL_TOKENS.hover },
  applyBtn: { flexDirection: 'row', alignItems: 'center', gap: space.s1, height: 36, paddingHorizontal: space.s3, borderRadius: radius.full, backgroundColor: SHELL_TOKENS.warm },
  applyText: { color: '#ffffff', fontFamily: face.strong, fontSize: font.label },
  settled: { color: SHELL_TOKENS.text2, fontFamily: face.body, fontSize: font.small },
  scroll: { flex: 1 },
  scrollContent: { padding: space.s4 },
  code: { borderRadius: radius.md, backgroundColor: SHELL_TOKENS.panel, paddingVertical: space.s2, overflow: 'hidden' },
  codeLine: { flexDirection: 'row', gap: space.s2, paddingHorizontal: space.s2, minHeight: 20 },
  codeHit: { backgroundColor: color.accentSoft },
  lineNum: { width: 36, color: SHELL_TOKENS.text3, fontFamily: MONO, fontSize: font.small, textAlign: 'right', lineHeight: leading.m },
  lineText: { flex: 1, color: SHELL_TOKENS.text, fontFamily: MONO, fontSize: font.small, lineHeight: leading.m },
  gap: { color: SHELL_TOKENS.text3, fontFamily: face.body, fontSize: font.small, paddingHorizontal: space.s3, paddingVertical: space.s1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s3, paddingHorizontal: space.s6 },
  emptyTitle: { ...type.title, color: SHELL_TOKENS.text },
  note: { ...type.body, color: SHELL_TOKENS.text3, textAlign: 'center', maxWidth: 360 },
  emptyActions: { flexDirection: 'row', gap: space.s2, marginTop: space.s2 },
  pillBtn: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: SHELL_TOKENS.hover },
  pillBtnText: { color: SHELL_TOKENS.text, fontFamily: face.strong, fontSize: font.label }
});
