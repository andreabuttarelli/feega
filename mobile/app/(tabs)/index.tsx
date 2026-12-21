import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../../src/app-state';
import { Column, Nav } from '../../src/layout';
import { color, face } from '../../src/theme';
import { ChatList } from '../../src/ui/ChatList';
import { Centered, useLayout } from '../../src/ui/Centered';
import { ThreadView } from '../../src/ui/ThreadView';

export default function Chats() {
  const { nav } = useLayout();
  const { openChat } = useApp();

  if (nav === Nav.Sidebar) {
    return <View style={styles.pane}>{openChat ? <ThreadView id={openChat} /> : <Text style={styles.hint}>pick a chat</Text>}</View>;
  }

  return (
    <Centered width={Column.List}>
      <ChatList selected={null} onPick={(id) => router.push(`/thread/${id}`)} />
    </Centered>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1, justifyContent: 'center', backgroundColor: color.panel },
  hint: { color: color.text3, fontFamily: face.body, fontSize: 15, textAlign: 'center' }
});
