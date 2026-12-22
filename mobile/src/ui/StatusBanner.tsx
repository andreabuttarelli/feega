import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { color, face, font, radius, space } from '../theme';
import { Banner, statusOf } from './status-banner';

export function StatusBanner() {
  const { connected, demo, linked } = useApp();
  const status = statusOf({ connected, demo, linked });

  if (status.banner === Banner.None) {
    return null;
  }

  if (status.banner === Banner.Computer) {
    return (
      <View style={styles.bar} accessible accessibilityLabel={`${status.label}, ${status.online ? 'connected' : 'offline'}`}>
        <View style={[styles.dot, status.online ? styles.on : styles.off]} />
        <Text style={styles.label} numberOfLines={1}>{status.label}</Text>
        <Text style={styles.state}>{status.online ? 'connected' : 'offline'}</Text>
      </View>
    );
  }

  return (
    <View style={styles.bar}>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>Demo</Text>
      </View>
      <Text style={[styles.label, styles.demoNote]} numberOfLines={1}>Sample chats</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Connect your computer" onPress={() => router.push('/connect')}>
        <Text style={styles.link}>Connect your computer</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.s2, marginHorizontal: space.s4, marginBottom: space.s2, paddingHorizontal: space.s3, height: 36, borderRadius: radius.md, backgroundColor: color.input },
  dot: { width: 8, height: 8, borderRadius: radius.full },
  on: { backgroundColor: color.online },
  off: { backgroundColor: color.text3 },
  label: { flex: 1, color: color.text, fontFamily: face.body, fontSize: font.md },
  demoNote: { color: color.text2 },
  state: { color: color.text3, fontSize: font.sm },
  badge: { paddingHorizontal: 8, height: 20, justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.statusBg },
  badgeText: { color: color.statusInk, fontFamily: face.strong, fontSize: font.sm },
  link: { color: color.primary, fontFamily: face.strong, fontSize: font.md }
});
