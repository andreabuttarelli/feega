import { router } from 'expo-router';
import { Blocks } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';
import { BAR_HEIGHT } from '../state/float-bar';
import { color } from '../theme';
import { barLook } from './bar-look';

const ICON = 22;

export function ConnectButton() {
  return (
    <Pressable style={styles.button} onPress={() => router.push('/apps')} accessibilityRole="button" accessibilityLabel="Connect apps">
      <Blocks size={ICON} color={color.bright} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { ...barLook, width: BAR_HEIGHT, alignItems: 'center', justifyContent: 'center' }
});
