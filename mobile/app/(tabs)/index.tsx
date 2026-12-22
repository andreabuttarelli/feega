import { router } from 'expo-router';
import { Settings, SquarePen } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../../src/app-state';
import { Column, Nav } from '../../src/layout';
import { color, space, type } from '../../src/theme';
import { ChatList } from '../../src/ui/ChatList';
import { Centered, useLayout } from '../../src/ui/Centered';
import { HeaderAction, Lead } from '../../src/ui/kit/Header';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { ProjectSwitch } from '../../src/ui/ProjectSwitch';
import { ThreadView } from '../../src/ui/ThreadView';
import { useOpenChat } from '../../src/ui/use-open-chat';

const ICON = 22;

export default function Chats() {
  const { nav } = useLayout();
  const { openChat } = useApp();
  useOpenChat(nav === Nav.Sidebar ? openChat : null);

  if (nav === Nav.Sidebar) {
    return <View style={styles.pane}>{openChat ? <ThreadView id={openChat} /> : <Text style={styles.hint}>pick a chat</Text>}</View>;
  }

  const actions = [
    <HeaderAction key="new" label="New chat" onPress={() => router.push('/thread/new')}>
      <SquarePen size={ICON} color={color.text} />
    </HeaderAction>,
    <HeaderAction key="settings" label="Settings" onPress={() => router.push('/settings')}>
      <Settings size={ICON} color={color.text} />
    </HeaderAction>
  ];

  return (
    <Screen title="chats" lead={Lead.None} actions={actions} body={Body.Fixed}>
      <Centered width={Column.List}>
        <ChatList selected={null} onPick={(id) => router.push(`/thread/${id}`)} header={<ProjectSwitch />} />
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1, justifyContent: 'center', backgroundColor: color.panel },
  hint: { ...type.body, color: color.text3, textAlign: 'center', paddingHorizontal: space.gutter }
});
