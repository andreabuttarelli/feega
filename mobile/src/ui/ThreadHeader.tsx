import { StyleSheet, Text, View } from 'react-native';
import { ChatStatus, LABEL } from '../state/status';
import type { Thread } from '../transport/types';
import { color, face, space, type } from '../theme';
import { FeegoFace } from './FeegoFace';
import { ProjectFace } from './ProjectFace';
import { useLooks } from './use-looks';
import { useWho } from './use-who';

const AVATAR = 32;

type Props = { id: string; thread: Thread | null; status: ChatStatus };

export function ThreadHeader({ id, thread, status }: Props) {
  const who = useWho(id, thread);
  const looks = useLooks(thread ? [thread.project] : []);
  if (!who) {
    return null;
  }

  if (!thread) {
    return (
      <View style={styles.row} accessible accessibilityLabel={who.name}>
        <FeegoFace size={AVATAR} />
        <Text style={styles.title} numberOfLines={1}>{who.name}</Text>
      </View>
    );
  }

  const state = LABEL[status];

  return (
    <View style={styles.row} accessible accessibilityLabel={`${who.name}, ${thread.title}, ${state}`}>
      {looks[thread.project] ? <ProjectFace look={looks[thread.project]} size={AVATAR} status={status} /> : <View style={styles.face} />}
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>{thread.title || who.name}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {[thread.title ? who.name : '', thread.project, ''].filter((part, at) => part || at === 2).join(' · ')}<Text style={status === ChatStatus.Idle ? undefined : styles.live}>{state}</Text>
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  text: { flexShrink: 1 },
  face: { width: AVATAR, height: AVATAR },
  title: { ...type.label, fontFamily: face.strong },
  meta: { ...type.small, color: color.text3 },
  live: { color: color.statusInk }
});
