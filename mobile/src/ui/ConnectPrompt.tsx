import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { color, face, space } from '../theme';
import { Button, ButtonLook } from './Button';

export function ConnectPrompt({ connectedNote, offlineNote }: { connectedNote: string; offlineNote: string }) {
  const { connected } = useApp();

  return (
    <View style={styles.box}>
      <Text style={styles.note}>{connected ? connectedNote : offlineNote}</Text>
      {connected ? null : <Button label="Connect a computer" look={ButtonLook.Primary} onPress={() => router.push('/connect')} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.s4, padding: space.s6, alignItems: 'stretch' },
  note: { color: color.text2, fontFamily: face.body, fontSize: 15, lineHeight: 22, textAlign: 'center' }
});
