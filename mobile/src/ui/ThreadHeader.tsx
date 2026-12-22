import { StyleSheet, Text, View } from 'react-native';
import type { Thread } from '../transport/types';
import { color, face, font } from '../theme';
import { whoOf } from '../state/who';
import { Avatar } from './Avatar';
import { useRoster } from './use-crew';

type Props = { thread: Thread | null; needsYou: boolean };

const stateOf = (thread: Thread, needsYou: boolean): string => {
  if (needsYou) {
    return 'needs you';
  }

  return thread.running ? 'working' : 'idle';
};

export function ThreadHeader({ thread, needsYou }: Props) {
  const { roster } = useRoster();
  if (!thread) {
    return null;
  }

  const who = whoOf(thread, roster);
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
