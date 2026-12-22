import { StyleSheet, Text, View } from 'react-native';
import type { Thread } from '../transport/types';
import { color, face, font } from '../theme';
import { Avatar } from './Avatar';
import { useWho } from './use-who';

type Props = { id: string; thread: Thread | null; needsYou: boolean };

const stateOf = (thread: Thread, needsYou: boolean): string => {
  if (needsYou) {
    return 'needs you';
  }

  return thread.running ? 'working' : 'idle';
};

export function ThreadHeader({ id, thread, needsYou }: Props) {
  const who = useWho(id, thread);
  if (!who) {
    return null;
  }

  if (!thread) {
    return (
      <View style={styles.row} accessible accessibilityLabel={who.name}>
        <Avatar name={who.seed} size={32} />
        <Text style={styles.title} numberOfLines={1}>{who.name}</Text>
      </View>
    );
  }

  const state = stateOf(thread, needsYou);

  return (
    <View style={styles.row} accessible accessibilityLabel={`${who.name}, ${thread.title}, ${state}`}>
      <Avatar name={who.seed} size={32} />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>{thread.title || who.name}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {thread.title ? `${who.name} · ` : ''}{thread.project} · <Text style={needsYou || thread.running ? styles.live : undefined}>{state}</Text>
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 260 },
  text: { flexShrink: 1 },
  title: { color: color.text, fontFamily: face.strong, fontSize: font.body },
  meta: { color: color.text3, fontSize: font.sm },
  live: { color: color.statusInk }
});
