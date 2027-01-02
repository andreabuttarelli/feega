import { StyleSheet, Text, View } from 'react-native';
import { ageOf } from '../age';
import { whereOf, type HomeRow } from '../state/home-chats';
import type { Speaker } from '../state/speaker';
import { color, face, radius, space, type } from '../theme';
import { AgentFace } from './AgentFace';
import { RowInView, type useRowsInView } from './on-screen';

const FACE = 52;

type Props = { row: HomeRow; speaker: Speaker; unread: boolean; inView: ReturnType<typeof useRowsInView> };

export function PhoneChatRow({ row: { thread, status, unstarted }, speaker, unread, inView }: Props) {
  return (
    <>
      <RowInView id={thread.id} rows={inView}>
        <AgentFace look={speaker.look} size={FACE} status={status} />
      </RowInView>
      <View style={styles.body}>
        <View style={styles.head}>
          <Text style={styles.title} numberOfLines={1}>{unstarted ? speaker.name : thread.title}</Text>
          {unread ? <View style={styles.dot} accessibilityLabel="Unread" /> : null}
          {unstarted ? null : <Text style={styles.time}>{ageOf(thread.updatedAt, Date.now())}</Text>}
        </View>
        <Text style={styles.line} numberOfLines={1}>{whereOf(thread)}</Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, minWidth: 0, gap: space.s1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  title: { ...type.body, fontFamily: face.strong, color: color.bright, flex: 1 },
  dot: { width: space.s2, height: space.s2, borderRadius: radius.full, backgroundColor: color.accent },
  time: { ...type.small, color: color.text3 },
  line: { ...type.small, color: color.text3 }
});
