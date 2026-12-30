import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import type { Speaker } from '../state/speaker';
import { ChatStatus } from '../state/status';
import { color, face, font, radius, space, type } from '../theme';
import { AgentFace } from './AgentFace';

const HEIGHT = 40;
const FACE = 28;
const SHOWN_MS = 5000;
const MOVE_MS = 220;
const RISE = -12;

type Props = { speaker: Speaker; onPress: () => void; onGone: () => void };

export function JoinedPill({ speaker, onPress, onGone }: Props) {
  const shown = useRef(new Animated.Value(0)).current;
  const gone = useRef(onGone);
  gone.current = onGone;

  useEffect(() => {
    const move = (toValue: number) => Animated.timing(shown, { toValue, duration: MOVE_MS, useNativeDriver: true });
    const play = Animated.sequence([move(1), Animated.delay(SHOWN_MS), move(0)]);
    play.start(({ finished }) => finished && gone.current());

    return () => play.stop();
  }, [shown]);

  return (
    <Animated.View style={{ opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] }) }] }}>
      <Pressable style={styles.pill} hitSlop={space.s1} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${speaker.name} joined. Open the chat`} accessibilityLiveRegion="polite">
        <AgentFace look={speaker.look} size={FACE} status={ChatStatus.Idle} />
        <Text style={styles.text} numberOfLines={1}>{speaker.name} joined</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: space.s2, height: HEIGHT, paddingLeft: space.s2, paddingRight: space.s4, borderRadius: radius.full, backgroundColor: color.card },
  text: { ...type.label, fontFamily: face.strong, fontSize: font.body, color: color.text, flexShrink: 1 }
});
