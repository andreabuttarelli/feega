import { router } from 'expo-router';
import { Plus, Search, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../../src/app-state';
import { Column, Nav } from '../../src/layout';
import { TAP, color, radius, space, type } from '../../src/theme';
import { AccountPill } from '../../src/ui/AccountPill';
import { ChatList, ListLook } from '../../src/ui/ChatList';
import { Centered, useLayout } from '../../src/ui/Centered';
import { HeaderAction, Lead } from '../../src/ui/kit/Header';
import { SearchField } from '../../src/ui/kit/Inputs';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { QuietLine } from '../../src/ui/QuietLine';
import { SearchPanel } from '../../src/ui/SearchPanel';
import { SwipesButton } from '../../src/ui/SwipesButton';
import { ThreadView } from '../../src/ui/ThreadView';
import { useOpenChat } from '../../src/ui/use-open-chat';
import { EditorAction } from '../../src/ui/EditorAction';

const ICON = 20;
const ROUND = 40;

function Round({ children }: { children: React.ReactNode }) {
  return <View style={styles.round}>{children}</View>;
}

export default function Chats() {
  const { nav } = useLayout();
  const { openChat, project, setProject } = useApp();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  useOpenChat(nav === Nav.Sidebar ? openChat : null);

  if (nav === Nav.Sidebar) {
    return <View style={styles.pane}>{openChat ? <ThreadView id={openChat} /> : <Text style={styles.hint}>pick a chat</Text>}</View>;
  }

  const stop = () => (setSearching(false), setQuery(''));
  const choose = (next: string | null) => (setProject(next), stop());

  const actions = searching
    ? [
        <HeaderAction key="cancel" label="Close search" onPress={stop}>
          <X size={ICON} color={color.text} />
        </HeaderAction>
      ]
    : [
        ...(project ? [<EditorAction key="editor" name={project} />] : []),
        <SwipesButton key="swipes" />,
        <HeaderAction key="search" label="Search" onPress={() => setSearching(true)}>
          <Round>
            <Search size={ICON} color={color.text} />
          </Round>
        </HeaderAction>,
        <HeaderAction key="new" label="New chat" onPress={() => router.push(project ? { pathname: '/thread/[id]', params: { id: 'new', project } } : '/thread/new')}>
          <Round>
            <Plus size={ICON} color={color.text} />
          </Round>
        </HeaderAction>
      ];

  const center = searching ? undefined : <AccountPill />;

  return (
    <Screen lead={Lead.None} center={center} actions={actions} body={Body.Fixed} column={Column.List}>
      <Centered width={Column.List}>
        {project && !searching ? (
          <Pressable style={styles.chip} onPress={() => setProject(null)} accessibilityRole="button" accessibilityLabel={`Remove the filter ${project}`}>
            <Text style={styles.chipText} numberOfLines={1}>{project}</Text>
            <X size={14} color={color.text2} />
          </Pressable>
        ) : null}
        {searching ? (
          <View style={styles.field}>
            <SearchField value={query} onChange={setQuery} placeholder="Search chats" />
          </View>
        ) : null}
        <QuietLine />
        {searching && query.trim() === '' ? <SearchPanel onChoose={choose} /> : null}
        <ChatList selected={null} onPick={(id) => router.push(`/thread/${id}`)} look={ListLook.Home} query={searching ? query : undefined} />
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1, justifyContent: 'center', backgroundColor: color.panel },
  hint: { ...type.body, color: color.text3, textAlign: 'center', paddingHorizontal: space.gutter },
  round: { width: ROUND, height: ROUND, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card },
  field: { paddingHorizontal: space.gutter, paddingTop: space.s2, paddingBottom: space.s3 },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP, marginLeft: space.gutter, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.card },
  chipText: { ...type.label, color: color.text, maxWidth: 220 }
});
