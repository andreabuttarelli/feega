import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Result } from '../cloud/open';
import { Phase, type Wake } from '../cloud/wake';
import { givenName, type Speaker } from '../state/speaker';
import { color, face, font, radius, space } from '../theme';
import { AgentFace } from './AgentFace';

const WAITING_FACE = 20;
const UNNAMED = 'Your agent';
const ANSWERING = 'is about to answer';
const NOT_SENT = 'Not sent yet.';
const NEEDS_PLAN = 'Your plan does not cover this yet.';

const actionOf = (wake: Wake) => (wake.result === Result.NeedsPlan ? 'See plans' : wake.phase === Phase.Refused ? 'Try again' : 'Send now');

const lineOf = (wake: Wake, name: string): string => {
  if (wake.phase === Phase.Waking) {
    return `${name} ${ANSWERING}`;
  }

  if (wake.phase === Phase.Idle) {
    return NOT_SENT;
  }

  return wake.result === Result.NeedsPlan ? NEEDS_PLAN : wake.line;
};

export function CloudWaiting({ wake, speaker, onRetry, answering = false }: { wake: Wake; speaker: Speaker; onRetry: () => void; answering?: boolean }) {
  if (wake.waiting.length === 0 || answering) {
    return null;
  }

  return (
    <View style={styles.row}>
      <AgentFace look={speaker.look} size={WAITING_FACE} />
      <Text style={styles.line}>{lineOf(wake, givenName(speaker) ?? UNNAMED)}</Text>
      {wake.phase === Phase.Waking ? null : (
        <Pressable accessibilityRole="button" style={styles.button} onPress={() => (wake.result === Result.NeedsPlan ? router.push('/paywall') : onRetry())}>
          <Text style={styles.label}>{actionOf(wake)}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  line: { flexShrink: 1, color: color.text3, fontFamily: face.body, fontSize: font.small },
  button: { paddingHorizontal: space.s3, paddingVertical: space.s2, borderRadius: radius.full, backgroundColor: color.primary },
  label: { color: color.primaryInk, fontFamily: face.body, fontSize: font.small }
});
