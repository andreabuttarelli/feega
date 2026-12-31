import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Speaker } from '../state/speaker';
import type { ChatStatus } from '../state/status';
import { TAP, color, face, space, type } from '../theme';
import { AgentFace } from './AgentFace';

const FACE = 36;

type Props = { speaker: Speaker; project: string; status: ChatStatus; onPress: () => void };

export function ChatHead({ speaker, project, status, onPress }: Props) {
  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${[speaker.name, project].filter(Boolean).join(', ')}. Avatar and routines`}>
      <AgentFace look={speaker.look} size={FACE} status={status} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>{speaker.name}</Text>
        {project ? <Text style={styles.project} numberOfLines={1}>{project}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { alignSelf: 'center', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP, paddingRight: space.s2 },
  pressed: { opacity: 0.6 },
  text: { flexShrink: 1 },
  name: { ...type.label, fontFamily: face.strong },
  project: { ...type.small, color: color.text3 }
});
