import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useApp } from '../app-state';
import { color, face, font, leading, space } from '../theme';
import { LinkState, MAY_BE_ASLEEP } from '../transport/reconnect';
import { troubleOf } from './status-banner';

const LINE: Record<Exclude<LinkState, LinkState.Connected>, (label: string, note: string) => string> = {
  [LinkState.Reconnecting]: (label) => `Reconnecting to ${label}`,
  [LinkState.Unreachable]: (label) => `Can't reach ${label}. Showing its last chats. ${MAY_BE_ASLEEP}`,
  [LinkState.Repair]: (_label, note) => note
};

export function ConnectionBanner({ style }: { style?: ViewStyle }) {
  const { linked } = useApp();
  const trouble = troubleOf(linked);
  if (!trouble || trouble.state === LinkState.Connected) {
    return null;
  }

  return (
    <View style={[styles.bar, style]} accessibilityRole="alert" testID="connection-banner">
      <Text style={styles.text}>{LINE[trouble.state](trouble.label, trouble.note)}</Text>
      {trouble.state === LinkState.Repair ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Scan again" onPress={() => router.push('/connect')}>
          <Text style={styles.action}>Scan again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: color.panel, borderBottomWidth: 1, borderBottomColor: color.statusBg, paddingHorizontal: space.s4, paddingVertical: space.s2, gap: space.s1, position: 'absolute', left: 0, right: 0, zIndex: 10 },
  text: { color: color.statusInk, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m },
  action: { color: color.text, fontFamily: face.strong, fontSize: font.label }
});
