import { Pressable, StyleSheet, Text } from 'react-native';
import { useApp } from '../app-state';
import { color, space, TAP, type } from '../theme';
import { statusOf } from './status-banner';

export function QuietLine() {
  const { connected, linked, reconnect } = useApp();
  const status = statusOf({ connected, linked });

  if (!connected || status.online || !status.label) {
    return null;
  }

  return (
    <Pressable style={styles.line} onPress={reconnect} accessibilityRole="button" accessibilityLabel={`${status.label} is offline. Try again`}>
      <Text style={styles.text} numberOfLines={1}>{status.label} is offline. Try again</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: TAP, justifyContent: 'center', paddingHorizontal: space.gutter },
  text: { ...type.small, color: color.statusInk }
});
