import { Pressable, StyleSheet, Text } from 'react-native';
import { useApp } from '../app-state';
import { missingLine } from '../state/no-chats';
import { color, space, TAP, type } from '../theme';
import { statusOf } from './status-banner';

export function QuietLine() {
  const { connected, linked, computer, reconnect } = useApp();
  const status = statusOf({ connected, linked });
  const offline = connected && !status.online && status.label ? `${status.label} is offline` : '';
  const line = missingLine(computer, linked.some((link) => link.online)) || offline;

  if (!line) {
    return null;
  }

  return (
    <Pressable style={styles.line} onPress={reconnect} accessibilityRole="button" accessibilityLabel={`${line}. Try again`}>
      <Text style={styles.text} numberOfLines={1}>{line}. Try again</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: TAP, justifyContent: 'center', paddingHorizontal: space.gutter },
  text: { ...type.small, color: color.warnInk }
});
