import { router } from 'expo-router';
import { Clock, Cpu, Search, X } from 'lucide-react-native';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Decision } from '../../../packages/swipe-model/src';
import { useApp } from '../../src/app-state';
import { SpaceState, useSpace } from '../../src/cloud/use-space';
import { Column, Nav } from '../../src/layout';
import { activeAgent, chooseCloudAgent, cloudAgentState, cloudStartLine, watchCloudAgent } from '../../src/state/cloud-agent';
import { barLift, listInset } from '../../src/state/float-bar';
import { lastModels, watchModels } from '../../src/state/last-models';
import { TABLET_HOME } from '../../src/state/tablet-home';
import type { Thread } from '../../src/transport/types';
import { countOf } from '../../src/swipes/count';
import { TAP, color, radius, space, type } from '../../src/theme';
import { AccountPill } from '../../src/ui/AccountPill';
import { AccountsSheet } from '../../src/ui/AccountsSheet';
import { AskBar } from '../../src/ui/AskBar';
import { ChatList, ListLook } from '../../src/ui/ChatList';
import { CloudAgentSheet } from '../../src/ui/CloudAgentSheet';
import { ConnectButton } from '../../src/ui/ConnectButton';
import { Centered, useLayout } from '../../src/ui/Centered';
import { DeckView } from '../../src/ui/DeckView';
import { TroubleNote, UndoPill } from '../../src/ui/DeckNotices';
import { useDeck } from '../../src/ui/DeckProvider';
import { FloatingBar } from '../../src/ui/FloatingBar';
import { HIDDEN_FROM_READERS } from '../../src/ui/hidden';
import { EdgeFade } from '../../src/ui/kit/EdgeFade';
import { HeaderAction, Lead } from '../../src/ui/kit/Header';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { JoinedPill } from '../../src/ui/JoinedPill';
import { NoticeButton } from '../../src/ui/NoticeButton';
import { ShownWhile } from '../../src/ui/on-screen';
import { QuietLine } from '../../src/ui/QuietLine';
import { SearchPanel } from '../../src/ui/SearchPanel';
import { useSettled } from '../../src/ui/use-settled';
import { StartChip } from '../../src/ui/StartChip';
import type { CardHandle } from '../../src/ui/SwipeCard';
import { SwipesButton } from '../../src/ui/SwipesButton';
import { StartScreen } from '../../src/ui/tablet/StartScreen';
import { ThreadView } from '../../src/ui/ThreadView';
import { useRoster } from '../../src/ui/use-crew';
import { useHomeDeck } from '../../src/ui/use-home-deck';
import { useOpenChat } from '../../src/ui/use-open-chat';
import { useRoom } from '../../src/ui/use-room';
import { useTeam } from '../../src/ui/use-team';

const ICON = 20;
const ROUND = 40;
const MAX_SCALE = 1.2;

function Round({ children }: { children: React.ReactNode }) {
  return <View style={styles.round}>{children}</View>;
}

export default function Chats() {
  const { nav } = useLayout();

  return TABLET_HOME && nav === Nav.Sidebar ? <StartScreen /> : <ChatsScreen />;
}

function ChatsScreen() {
  const { nav } = useLayout();
  const { openChat, project, setProject } = useApp();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const { waiting, dismissTrouble } = useDeck();
  const { over, open, putAside } = useHomeDeck(openChat);
  const { bottom } = useSafeAreaInsets();
  const room = useRoom();
  const [above, setAbove] = useState(0);
  const { speak } = useTeam();
  const own = useSpace();
  const { roster } = useRoster();
  const models = useSyncExternalStore(watchModels, lastModels, lastModels);
  const savedCloudAgent = useSyncExternalStore(watchCloudAgent, cloudAgentState, cloudAgentState);
  const [pickingCloud, setPickingCloud] = useState(false);
  useEffect(() => void (own.space || setPickingCloud(false)), [own.space]);
  const [connecting, setConnecting] = useState<string | null>(null);
  const { settled, drop } = useSettled();
  const [joined, setJoined] = useState<Thread | null>(null);
  const card = useRef<CardHandle>(null);
  useOpenChat(nav === Nav.Sidebar && !over ? openChat : null);
  const chosenCloudAgent = activeAgent(savedCloudAgent);
  const cloudLine = cloudStartLine(savedCloudAgent, roster.providers, models);
  const showCloudChip = own.state === SpaceState.Ready && own.space !== null && cloudLine !== '';

  const deckTitle = <Text style={type.title} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE} accessibilityRole="header">{countOf(waiting)}</Text>;
  const deckActions = [
    <NoticeButton key="notify" />,
    <HeaderAction key="later" label="Later" onPress={() => card.current?.fling(Decision.Later)}>
      <Clock size={ICON} color={color.text} />
    </HeaderAction>,
    <Pressable key="chats" style={styles.aside} onPress={putAside} accessibilityRole="button">
      <Text style={type.label} maxFontSizeMultiplier={MAX_SCALE}>Show chats</Text>
    </Pressable>
  ];

  if (nav === Nav.Sidebar && over) {
    return (
      <Screen lead={Lead.None} center={deckTitle} actions={deckActions} body={Body.Fixed} column={Column.Form}>
        <DeckView card={card} />
      </Screen>
    );
  }

  if (nav === Nav.Sidebar) {
    return <View style={styles.pane}>{openChat ? <ThreadView id={openChat} /> : <Text style={styles.hint}>pick a chat</Text>}</View>;
  }

  const stop = () => (Keyboard.dismiss(), setSearching(false), setQuery(''));
  const choose = (next: string | null) => (setProject(next), stop());

  const actions = searching
    ? [
        <HeaderAction key="cancel" label="Close search" onPress={stop}>
          <X size={ICON} color={color.text} />
        </HeaderAction>
      ]
    : [
        <HeaderAction key="search" label="Search chats" onPress={() => setSearching(true)}>
          <Round>
            <Search size={ICON} color={color.text} />
          </Round>
        </HeaderAction>
      ];

  const searchTitle = <Text style={type.title} accessibilityRole="header">Search</Text>;
  const homeLead = (
    <View style={styles.heading}>
      <AccountPill />
    </View>
  );

  const top = joined ? <JoinedPill key={joined.id} speaker={speak(joined)} onPress={() => (setJoined(null), router.push(`/thread/${joined.id}`))} onGone={() => setJoined(null)} /> : <SwipesButton onPress={open} />;

  return (
    <Screen lead={Lead.None} center={over ? deckTitle : searching ? searchTitle : homeLead} overlay={over || searching ? null : top} actions={over ? deckActions : actions} body={Body.Fixed} column={over ? Column.Form : Column.List}>
      <View style={styles.chats} {...(over ? HIDDEN_FROM_READERS : {})}>
        <Centered width={Column.List}>
          {project && !searching ? (
            <Pressable style={styles.chip} onPress={() => setProject(null)} accessibilityRole="button" accessibilityLabel={`Remove the filter ${project}`}>
              <Text style={styles.chipText} numberOfLines={1}>{project}</Text>
              <X size={14} color={color.text2} />
            </Pressable>
          ) : null}
          {over ? null : <QuietLine />}
          {searching && query.trim() === '' ? <SearchPanel onChoose={choose} /> : null}
          <View style={styles.chats}>
            <ShownWhile shown={!over}>
              <ChatList selected={null} onPick={(id) => router.push(`/thread/${id}`)} onStart={(name) => router.push({ pathname: '/thread/[id]', params: { id: 'new', project: name, fixed: '1' } })} onJoined={setJoined} look={ListLook.Home} query={searching ? query : undefined} inset={listInset(room, above)} />
            </ShownWhile>
            <EdgeFade />
          </View>
        </Centered>
        {over ? null : searching ? (
          <FloatingBar
            above={
              <>
                <TroubleNote onPress={waiting > 0 ? open : dismissTrouble} />
                <UndoPill />
              </>
            }
            onAbove={setAbove}
            lift={barLift(room)}
            value={query}
            onChange={setQuery}
            onFocus={() => setSearching(true)}
            autoFocus
            placeholder="Search chats"
          />
        ) : (
          <AskBar
            lead={<ConnectButton />}
            above={
              <>
                <TroubleNote onPress={waiting > 0 ? open : dismissTrouble} />
                <UndoPill />
                {showCloudChip ? (
                  <View style={styles.start}>
                    <StartChip icon={Cpu} text={cloudLine} label={`${cloudLine}. Change`} onPress={() => (drop(), setPickingCloud(true))} />
                  </View>
                ) : null}
              </>
            }
            onAbove={setAbove}
            lift={barLift(room)}
            onPress={() => router.push({ pathname: '/thread/[id]', params: { id: 'new' } })}
          />
        )}
      </View>
      {over ? (
        <View style={[styles.over, { paddingBottom: bottom }]} accessibilityViewIsModal>
          <DeckView card={card} />
        </View>
      ) : null}
      {pickingCloud && own.space ? (
        <CloudAgentSheet
          accounts={savedCloudAgent.accounts}
          selected={chosenCloudAgent}
          onPick={(agent) => (void chooseCloudAgent(agent), setPickingCloud(false))}
          onConnect={(agent) => (setPickingCloud(false), settled(() => setConnecting(agent)))}
          onClose={() => setPickingCloud(false)}
        />
      ) : null}
      {connecting && own.space ? <AccountsSheet space={own.space} start={connecting} onClose={() => setConnecting(null)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chats: { flex: 1 },
  aside: { minHeight: TAP, justifyContent: 'center', paddingHorizontal: space.s2 },
  over: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: color.scrim },
  pane: { flex: 1, justifyContent: 'center', backgroundColor: color.panel },
  hint: { ...type.body, color: color.text3, textAlign: 'center', paddingHorizontal: space.gutter },
  round: { width: ROUND, height: ROUND, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card },
  heading: { flexDirection: 'row' },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP, marginLeft: space.gutter, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.card },
  chipText: { ...type.label, color: color.text, maxWidth: 220 },
  start: { alignSelf: 'flex-start' }
});
