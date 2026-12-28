import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { NoChatsAction, noChats } from '../state/no-chats';
import { color, space, type } from '../theme';
import { Button } from './Button';
import { FeegoFace } from './FeegoFace';
import { WhereSheet } from './WhereSheet';

const FACE = 72;

export function HomeEmpty() {
  const { connected, linked, reconnect } = useApp();
  const { note, action } = noChats({ connected, online: linked.some((link) => link.online) });
  const [choosing, setChoosing] = useState(false);

  const ACTIONS: Record<NoChatsAction, { label: string; run: () => void }> = {
    [NoChatsAction.ConnectComputer]: { label: 'Choose where Feega runs', run: () => setChoosing(true) },
    [NoChatsAction.StartChat]: { label: 'New chat', run: () => router.push('/thread/new') },
    [NoChatsAction.TryAgain]: { label: 'Try again', run: reconnect }
  };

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
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s4, paddingHorizontal: space.s8, paddingVertical: space.s12 },
  note: { ...type.body, color: color.text2, textAlign: 'center' }
});
