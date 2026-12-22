import { StyleSheet, Text, View } from 'react-native';
import { ChatStatus, LABEL } from '../state/status';
import type { Thread } from '../transport/types';
import { color, face, font } from '../theme';
import { Avatar } from './Avatar';
import { useWho } from './use-who';

type Props = { id: string; thread: Thread | null; status: ChatStatus };

export function ThreadHeader({ id, thread, status }: Props) {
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

  const state = LABEL[status];

  return (
    <View style={styles.row} accessible accessibilityLabel={`${who.name}, ${thread.title}, ${state}`}>
      <Avatar name={who.seed} size={32} />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>{thread.title || who.name}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {thread.title ? `${who.name} · ` : ''}{thread.project} · <Text style={status === ChatStatus.Idle ? undefined : styles.live}>{state}</Text>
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
