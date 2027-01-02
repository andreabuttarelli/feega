import { Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { mergeKept } from '../cloud/kept-list';
import { useKeptGroups } from '../cloud/use-kept';
import { homeOf } from '../state/home-chats';
import { isUnread } from '../state/seen';
import { LABEL } from '../state/status';
import { TAP, color, face, radius, space, type } from '../theme';
import { useTransport } from '../transport/context';
import type { Proposal, Thread } from '../transport/types';
import { AgentFace } from './AgentFace';
import { Sheet, SheetSize } from './Sheet';
import { useProjectList } from './use-projects';
import { useSeen } from './use-seen';
import { rememberVoices, useTeam } from './use-team';

const FACE = 44;

type Props = { project: string; current: string; onPick: (chat: string) => void; onNew: () => void; onClose: () => void };

export function ProjectChatsSheet({ project, current, onPick, onNew, onClose }: Props) {
  const transport = useTransport();
  const { speak } = useTeam();
  const { projects } = useProjectList();
  const { groups, refresh: refreshKept } = useKeptGroups(projects);
  const [machine, setMachine] = useState<Thread[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const threads = mergeKept(machine, groups);
  const seen = useSeen(threads);

  useEffect(() => {
    void refreshKept();
    void transport.proposals().then(setProposals, () => undefined);
    void transport.listThreads().then((found) => (rememberVoices(found), setMachine(found)), () => undefined);
  }, [transport, refreshKept]);

  const rows = homeOf(threads, proposals, project, '').map((row) => ({ ...row, speaker: speak(row.thread) }));
  const shared = (name: string) => rows.filter((row) => row.speaker.name === name).length > 1;

  return (
    <Sheet title={project} size={SheetSize.Tall} onClose={onClose}>
      {rows.map(({ thread, status, line, speaker }) => {
        const unread = thread.id !== current && isUnread(thread, seen);

        return (
          <Pressable key={thread.id} style={[styles.row, thread.id === current && styles.current]} onPress={() => onPick(thread.id)} accessibilityRole="button" accessibilityState={{ selected: thread.id === current }} accessibilityLabel={`${speaker.name}, ${thread.title}, ${LABEL[status]}${unread ? ', unread' : ''}. ${line}`}>
            <AgentFace look={speaker.look} size={FACE} status={status} />
            <View style={styles.text}>
              <View style={styles.head}>
                <Text style={styles.name} numberOfLines={1}>{speaker.name}</Text>
                {shared(speaker.name) ? <Text style={styles.title} numberOfLines={1}>{thread.title}</Text> : null}
              </View>
              <Text style={styles.line} numberOfLines={1}>{line}</Text>
            </View>
            {unread ? <View style={styles.dot} /> : null}
          </Pressable>
        );
      })}
      <Pressable style={styles.row} onPress={onNew} accessibilityRole="button">
        <View style={styles.plus}>
          <Plus size={20} color={color.text} />
        </View>
        <Text style={styles.name}>new chat</Text>
      </Pressable>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP + space.s4, paddingHorizontal: space.s3, paddingVertical: space.s2, marginHorizontal: -space.s3, borderRadius: radius.md },
  current: { backgroundColor: color.card },
  text: { flex: 1, minWidth: 0, gap: space.s1 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: space.s2 },
  name: { ...type.body, fontFamily: face.strong, color: color.bright, flexShrink: 1 },
  title: { ...type.small, color: color.text3, flex: 1 },
  line: { ...type.small, color: color.text2 },
  dot: { width: space.s2, height: space.s2, borderRadius: radius.full, backgroundColor: color.accent },
  plus: { width: FACE, height: FACE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card }
});
