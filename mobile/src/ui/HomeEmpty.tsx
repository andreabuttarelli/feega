import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { noChats } from '../state/no-chats';
import { color, space, type } from '../theme';
import { FeegoFace } from './FeegoFace';

const FACE = 72;

export function HomeEmpty() {
  const { connected, linked } = useApp();
  const { note } = noChats({ connected, online: linked.some((link) => link.online) });

  return (
    <View style={styles.empty}>
      <FeegoFace size={FACE} />
      <Text style={styles.note}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s4, paddingHorizontal: space.s8, paddingVertical: space.s12 },
  note: { ...type.body, color: color.text2, textAlign: 'center' }
});
