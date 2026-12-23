import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { TAP, color, radius, space, type } from '../theme';
import { Banner, statusOf } from './status-banner';

export function StatusBanner() {
  const { connected, linked } = useApp();
  const status = statusOf({ connected, linked });

  if (status.banner === Banner.None) {
    return null;
  }

  return (
    <View style={styles.line} accessible accessibilityLabel={`${status.label}, ${status.online ? 'connected' : 'offline'}`}>
      <View style={[styles.dot, status.online ? styles.on : styles.off]} />
      <Text style={styles.label} numberOfLines={1}>{status.label} · {status.online ? 'connected' : 'offline'}</Text>
    </View>
  );
}

const DOT = 8;

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP },
  dot: { width: DOT, height: DOT, borderRadius: radius.full },
  on: { backgroundColor: color.accent },
  off: { backgroundColor: color.text3 },
  label: { ...type.small, flex: 1, color: color.text3 }
});
