import { StyleSheet, Text, View } from 'react-native';
import { ageOf } from '../age';
import type { HomeRow } from '../state/home-chats';
import { relativeTo } from '../state/project-path';
import type { Speaker } from '../state/speaker';
import { color, face, radius, space, type } from '../theme';
import { AgentFace } from './AgentFace';
import { RowInView, type useRowsInView } from './on-screen';

const FACE = 52;

type Props = { row: HomeRow; speaker: Speaker; unread: boolean; inView: ReturnType<typeof useRowsInView> };

export function PhoneChatRow({ row: { thread, status, line, unstarted }, speaker, unread, inView }: Props) {
  return (
    <>
      <RowInView id={thread.id} rows={inView}>
        <AgentFace look={speaker.look} size={FACE} status={status} />
      </RowInView>
      <View style={styles.body}>
        <View style={styles.head}>
          <View style={styles.who}>
            <Text style={styles.name} numberOfLines={1}>{speaker.name}</Text>
            <Text style={styles.project} numberOfLines={1}>{thread.project}</Text>
          </View>
          {unread ? <View style={styles.dot} accessibilityLabel="Unread" /> : null}
          {unstarted ? null : <Text style={styles.time}>{ageOf(thread.updatedAt, Date.now())}</Text>}
        </View>
        <Text style={styles.line} numberOfLines={1}>{relativeTo(thread.cwd, line)}</Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, minWidth: 0, gap: space.s1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  who: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: space.s2 },
  name: { ...type.body, fontFamily: face.strong, color: color.bright, flexShrink: 1, maxWidth: '65%' },
  project: { ...type.small, color: color.text3, flex: 1 },
  dot: { width: space.s2, height: space.s2, borderRadius: radius.full, backgroundColor: color.accent },
  time: { ...type.small, color: color.text3 },
  line: { ...type.body, color: color.text2 }
});
