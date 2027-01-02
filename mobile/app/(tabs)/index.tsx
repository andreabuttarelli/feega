import { router } from 'expo-router';
import { Cpu, Search, X } from 'lucide-react-native';
import { useState, useSyncExternalStore } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../../src/app-state';
import { SpaceState, useSpace } from '../../src/cloud/use-space';
import { CLOUD_AGENT } from '../../src/cloud/wake';
import { Column, Nav } from '../../src/layout';
import { barLift, listInset } from '../../src/state/float-bar';
import { lastModels, watchModels } from '../../src/state/last-models';
import { modelLine } from '../../src/state/new-chat';
import { TABLET_HOME } from '../../src/state/tablet-home';
import type { Thread } from '../../src/transport/types';
import { TAP, color, radius, space, type } from '../../src/theme';
import { AccountPill } from '../../src/ui/AccountPill';
import { AskBar, BarGround } from '../../src/ui/AskBar';
import { Centered, useLayout } from '../../src/ui/Centered';
import { ChatList, ListLook } from '../../src/ui/ChatList';
import { ConnectButton } from '../../src/ui/ConnectButton';
import { TroubleNote, UndoPill } from '../../src/ui/DeckNotices';
import { useDeck } from '../../src/ui/DeckProvider';
import { FloatingBar } from '../../src/ui/FloatingBar';
import { HomeWave, WaveRoom, type Centre } from '../../src/ui/HomeWave';
import { InboxRow } from '../../src/ui/InboxRow';
import { JoinedPill } from '../../src/ui/JoinedPill';
import { SearchPanel } from '../../src/ui/SearchPanel';
import { StartChip } from '../../src/ui/StartChip';
import { ThreadView } from '../../src/ui/ThreadView';
import { EdgeFade } from '../../src/ui/kit/EdgeFade';
import { HeaderAction, Lead } from '../../src/ui/kit/Header';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { StartScreen } from '../../src/ui/tablet/StartScreen';
import { useRoster } from '../../src/ui/use-crew';
import { useOpenChat } from '../../src/ui/use-open-chat';
import { useRoom } from '../../src/ui/use-room';
import { useTeam } from '../../src/ui/use-team';

const ICON = 20;
const ROUND = 40;

function Round({ children }: { children: React.ReactNode }) {
  return <View style={styles.round}>{children}</View>;
}

export default function Chats() {
  const { nav } = useLayout();

  return TABLET_HOME && nav === Nav.Sidebar ? <StartScreen /> : <ChatsScreen />;
}

function ChatsScreen() {
  const { nav } = useLayout();
  const { away, openChat, project, setProject } = useApp();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const { waiting, dismissTrouble } = useDeck();
  const room = useRoom();
  const [above, setAbove] = useState(0);
  const { speak } = useTeam();
  const own = useSpace();
  const { roster } = useRoster();
  const models = useSyncExternalStore(watchModels, lastModels, lastModels);
  const [joined, setJoined] = useState<Thread | null>(null);
  const [wave, setWave] = useState<Centre | null>(null);
  useOpenChat(nav === Nav.Sidebar ? openChat : null);
  const cloudLine = modelLine(CLOUD_AGENT, roster.providers, models);
  const showCloudChip = away && own.state === SpaceState.Ready && own.space !== null && cloudLine !== '';

  if (nav === Nav.Sidebar) {
    return <View style={styles.pane}>{openChat ? <ThreadView id={openChat} /> : <Text style={styles.hint}>pick a chat</Text>}</View>;
  }

  const openInbox = () => router.push('/inbox');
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

  const top = joined && !searching ? <JoinedPill key={joined.id} speaker={speak(joined)} onPress={() => (setJoined(null), router.push(`/thread/${joined.id}`))} onGone={() => setJoined(null)} /> : null;

  return (
    <WaveRoom.Provider value={setWave}>
      <Screen lead={Lead.None} center={searching ? searchTitle : homeLead} overlay={top} backdrop={wave ? <HomeWave centre={wave} /> : null} actions={actions} body={Body.Fixed} column={Column.List}>
        <View style={styles.chats}>
          <Centered width={Column.List}>
            {project && !searching ? (
              <Pressable style={styles.chip} onPress={() => setProject(null)} accessibilityRole="button" accessibilityLabel={`Remove the filter ${project}`}>
                <Text style={styles.chipText} numberOfLines={1}>{project}</Text>
                <X size={14} color={color.text2} />
              </Pressable>
            ) : null}
            {searching ? null : <InboxRow onPress={openInbox} />}
            {searching && query.trim() === '' ? <SearchPanel onChoose={choose} /> : null}
            <View style={styles.chats}>
              <ChatList
                selected={null}
                onPick={(id) => router.push(`/thread/${id}`)}
                onStart={(name) => router.push({ pathname: '/thread/[id]', params: { id: 'new', project: name, fixed: '1' } })}
                onJoined={setJoined}
                look={ListLook.Home}
                query={searching ? query : undefined}
                inset={listInset(room, above)}
              />
              {wave ? null : <EdgeFade />}
            </View>
          </Centered>
          {searching ? (
            <FloatingBar
              above={
                <>
                  <TroubleNote onPress={waiting > 0 ? openInbox : dismissTrouble} />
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
              ground={wave ? BarGround.Clear : BarGround.Faded}
              above={
                <>
                  <TroubleNote onPress={waiting > 0 ? openInbox : dismissTrouble} />
                  <UndoPill />
                  {showCloudChip ? (
                    <View style={styles.start}>
                      <StartChip icon={Cpu} text={cloudLine} label={`${cloudLine}. In Cloud, Feega answers`} />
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
      </Screen>
    </WaveRoom.Provider>
  );
}

const styles = StyleSheet.create({
  chats: { flex: 1 },
  pane: { flex: 1, justifyContent: 'center', backgroundColor: color.panel },
  hint: { ...type.body, color: color.text3, textAlign: 'center', paddingHorizontal: space.gutter },
  round: { width: ROUND, height: ROUND, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card, marginRight: space.s3 },
  heading: { flexDirection: 'row', marginLeft: -space.s1 },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP, marginLeft: space.gutter, marginBottom: space.s2, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.card },
  chipText: { ...type.label, color: color.text, maxWidth: 220 },
  start: { alignSelf: 'flex-start' }
});
