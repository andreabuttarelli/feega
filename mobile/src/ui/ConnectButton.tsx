import { router } from 'expo-router';
import { Blocks } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';
import { TAP, color, radius, space } from '../theme';

const ICON = 20;

export function ConnectButton() {
  return (
    <Pressable style={styles.button} hitSlop={space.s1} onPress={() => router.push('/apps')} accessibilityRole="button" accessibilityLabel="Connect apps">
      <Blocks size={ICON} color={color.text} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card }
});
