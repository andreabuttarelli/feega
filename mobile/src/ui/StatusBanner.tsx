import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { ChevronRight } from 'lucide-react-native';
import { TAP, color, radius, space, type } from '../theme';
import { Banner, statusOf } from './status-banner';

export function StatusBanner() {
  const { connected, demo, linked } = useApp();
  const status = statusOf({ connected, demo, linked });

  if (status.banner === Banner.None) {
    return null;
  }

  if (status.banner === Banner.Computer) {
    return (
      <View style={styles.line} accessible accessibilityLabel={`${status.label}, ${status.online ? 'connected' : 'offline'}`}>
        <View style={[styles.dot, status.online ? styles.on : styles.off]} />
        <Text style={styles.label} numberOfLines={1}>{status.label} · {status.online ? 'connected' : 'offline'}</Text>
      </View>
    );
  }

  return (
    <Pressable style={styles.line} accessibilityRole="button" accessibilityLabel="Connect your computer" onPress={() => router.push('/connect')}>
      <Text style={styles.label} numberOfLines={1}>Demo, sample chats. Connect your computer</Text>
      <ChevronRight size={ICON} color={color.text3} />
    </Pressable>
  );
}

const ICON = 16;
const DOT = 8;

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP },
  dot: { width: DOT, height: DOT, borderRadius: radius.full },
  on: { backgroundColor: color.online },
  off: { backgroundColor: color.text3 },
  label: { ...type.small, flex: 1, color: color.text3 }
});
