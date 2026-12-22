import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { NoChatsAction, noChats } from '../state/no-chats';
import { color, face, font, leading, space } from '../theme';
import { Button, ButtonLook } from './Button';

const ACTION: Record<NoChatsAction, { label: string; route: '/thread/new' | '/connect' }> = {
  [NoChatsAction.StartChat]: { label: 'Start a chat', route: '/thread/new' },
  [NoChatsAction.ConnectComputer]: { label: 'Connect a computer', route: '/connect' }
};

export function ConnectPrompt() {
  const { connected } = useApp();
  const { note, action } = noChats(connected);

  return (
    <View style={styles.box}>
      <Text style={styles.note}>{note}</Text>
      <Button label={ACTION[action].label} look={ButtonLook.Primary} onPress={() => router.push(ACTION[action].route)} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.s4, padding: space.s6, alignItems: 'stretch' },
  note: { color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b, textAlign: 'center' }
});
