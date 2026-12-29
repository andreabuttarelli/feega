import { Undo2 } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text } from 'react-native';
import { Feel, feel } from '../haptics';
import { TAP, color, radius, space, type } from '../theme';
import { UNDO_WINDOW_MS, useDeck } from './DeckProvider';

const ICON = 14;

function Countdown({ until }: { until: number }) {
  const remaining = Math.max(0, until - Date.now());
  const left = useRef(new Animated.Value(remaining / UNDO_WINDOW_MS)).current;

  useEffect(() => {
    Animated.timing(left, { toValue: 0, duration: Math.max(0, until - Date.now()), easing: Easing.linear, useNativeDriver: false }).start();
  }, [left, until]);

  return <Animated.View style={[styles.countdown, { width: left.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />;
}

export function UndoPill() {
  const { undoBy, undo } = useDeck();
  if (undoBy === null) {
    return null;
  }

  return (
    <Pressable style={styles.undo} onPress={() => (feel(Feel.Select), undo())} accessibilityRole="button" accessibilityLabel="Undo">
      <Countdown key={undoBy} until={undoBy} />
      <Undo2 size={ICON} color={color.text} />
      <Text style={styles.undoText}>Undo</Text>
    </Pressable>
  );
}

export function TroubleNote({ onPress }: { onPress: () => void }) {
  const { trouble } = useDeck();
  if (trouble === null) {
    return null;
  }

  return (
    <Pressable style={styles.trouble} onPress={onPress} accessibilityRole="alert">
      <Text style={styles.troubleText}>Could not apply it: {trouble}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  countdown: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: color.lineStrong },
  undo: { overflow: 'hidden', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.dialog },
  undoText: type.small,
  trouble: { minHeight: TAP, justifyContent: 'center', paddingHorizontal: space.s3, borderRadius: radius.sm, backgroundColor: color.primary },
  troubleText: { ...type.small, color: color.primaryInk }
});
