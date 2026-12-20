import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { brand, face, space } from '../theme';
import { Button, ButtonLook } from './Button';

export function ConnectPrompt({ connectedNote, offlineNote }: { connectedNote: string; offlineNote: string }) {
  const { connected } = useApp();

  return (
    <View style={styles.box}>
      <Text style={styles.note}>{connected ? connectedNote : offlineNote}</Text>
      {connected ? null : <Button label="connect a computer" look={ButtonLook.Orange} onPress={() => router.push('/connect')} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.s4, padding: space.s6, alignItems: 'stretch' },
  note: { color: brand.ink2, fontFamily: face.body, fontSize: 17, lineHeight: 25, textAlign: 'center' }
});
