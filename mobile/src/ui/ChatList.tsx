import { Download, LoaderCircle } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ageOf } from '../age';
import { useApp } from '../app-state';
import { Step, back, begin, chosen, deleting, type Flow } from '../state/chat-actions';
import { Group, sectionsOf, type HomeRow } from '../state/home-chats';
import { relativeTo } from '../state/project-path';
import { isUnread } from '../state/seen';
import { ChatStatus } from '../state/status';
import { whoOf } from '../state/who';
import { TAP, color, face, radius, space, type } from '../theme';
import { useTransport } from '../transport/context';
import type { Proposal, Thread } from '../transport/types';
import { Avatar } from './Avatar';
import { ChatMenuSheet, DeleteSheet, RenameSheet } from './ChatSheets';
import { HomeEmpty } from './HomeEmpty';
import { SearchField } from './kit/Inputs';
import { ImportSheet } from './ImportSheet';
import { useMoving } from './pixel/use-moving';
import { Spin } from './Spin';
import { StatusBanner } from './StatusBanner';
import { SwipeRow } from './SwipeRow';
import { useRoster } from './use-crew';
import { useSeen } from './use-seen';
import { useWork, useWorkActions } from './use-work';

const LIST_POLL_MS = 4000;
const SETTLE_MS = 500;
const AVATAR = 40;
const WORKING_ICON = 14;

type Entry = { key: string; title: Group | null; row: HomeRow | null };

const entriesOf = (sections: ReturnType<typeof sectionsOf>): Entry[] =>
  sections.flatMap((section) => [...(section.group ? [{ key: `title:${section.group}`, title: section.group, row: null }] : []), ...section.rows.map((row) => ({ key: row.thread.id, title: null, row }))]);

function Alive() {
  const moving = useMoving();
  const mark = <LoaderCircle size={WORKING_ICON} color={color.statusInk} />;

  return <View style={styles.alive} accessibilityLabel="Working">{moving ? <Spin>{mark}</Spin> : mark}</View>;
}
const TOOLS_H = TAP + space.s1 + space.s3;

const message = (error: unknown): string => String((error as Error)?.message ?? error);

type Props = { selected: string | null; onPick: (id: string) => void; header?: ReactNode };

export function ChatList({ selected, onPick, header }: Props) {
  const transport = useTransport();
  const { project } = useApp();
  const [all, setAll] = useState<Thread[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [query, setQuery] = useState('');
  const [flow, setFlow] = useState<Flow>(begin);
  const [swiped, setSwiped] = useState<string | null>(null);
  const [failure, setFailure] = useState('');
  const [importing, setImporting] = useState(false);
  const { roster } = useRoster();
  const seen = useSeen(all);
  const work = useWork(all, null);
  const act = useWorkActions();

  const list = useRef<FlatList<Entry>>(null);
  const [viewport, setViewport] = useState(0);
  const tucked = useRef(false);

  const read = useCallback(() => {
    void transport.proposals().then(setProposals, () => undefined);

    return transport.listThreads().then(setAll, () => undefined);
  }, [transport]);

  useEffect(() => {
    void read();
    const timer = setInterval(read, LIST_POLL_MS);

    return () => clearInterval(timer);
  }, [read]);

  const entries = useMemo(() => entriesOf(sectionsOf(all, proposals, project, query)), [all, proposals, project, query]);
  const target = all.find((thread) => thread.id === flow.chat);
  const close = () => (setFlow(back()), setFailure(''), setSwiped(null));

  const rename = async (title: string) => {
    if (!target) {
      return;
    }

    try {
      await transport.rename(target.id, title);
      setAll((current) => current.map((thread) => (thread.id === target.id ? { ...thread, title } : thread)));
      close();
      setTimeout(read, SETTLE_MS);
    } catch (error) {
      setFailure(message(error));
    }
  };

  const remove = async () => {
    const id = deleting(flow);
    if (!id) {
      return;
    }

    try {
      await transport.remove(id);
      setAll((current) => current.filter((thread) => thread.id !== id));
      close();
      setTimeout(read, SETTLE_MS);
    } catch (error) {
      setFailure(message(error));
    }
  };

  const search = (
    <View style={styles.tools}>
      <View style={styles.fill}>
        <SearchField value={query} onChange={setQuery} placeholder="Search chats" />
      </View>
      <Pressable style={styles.import} onPress={() => setImporting(true)} accessibilityRole="button" accessibilityLabel="Import conversation">
        <Download size={20} color={color.text} />
      </Pressable>
    </View>
  );

  return (
    <>
      <FlatList
        ref={list}
        onLayout={(event) => setViewport(event.nativeEvent.layout.height)}
        onContentSizeChange={() => !tucked.current && viewport > 0 && ((tucked.current = true), list.current?.scrollToOffset({ offset: TOOLS_H, animated: false }))}
        data={entries}
        keyExtractor={(entry) => entry.key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, { minHeight: viewport + TOOLS_H }]}
        ListHeaderComponent={
          <>
            {search}
            <View style={styles.scope}>
              {header}
              <StatusBanner />
            </View>
          </>
        }
        ListEmptyComponent={
          query.trim() !== '' ? (
            <Text style={styles.none}>No chats match "{query.trim()}".</Text>
          ) : (
            <HomeEmpty />
          )
        }
        renderItem={({ item: entry }) => {
          if (!entry.row) {
            return <Text style={styles.group} accessibilityRole="header">{entry.title}</Text>;
          }

          const { thread: item, status, line } = entry.row;
          const who = whoOf(item, roster);
          const unread = isUnread(item, seen);

          return (
            <SwipeRow name={item.title} open={swiped === item.id} onOpen={() => setSwiped(item.id)} onClose={() => swiped === item.id && setSwiped(null)} onRename={() => setFlow(chosen(item.id, Step.Rename))} onDelete={() => setFlow(chosen(item.id, Step.Delete))}>
              <Pressable
                style={[styles.row, selected === item.id && styles.selected]}
                onPress={() => (swiped ? setSwiped(null) : onPick(item.id))}
                onLongPress={() => setFlow(chosen(item.id))}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}, ${status}${unread ? ', unread' : ''}`}
              >
                <Avatar name={who.seed} size={AVATAR} />
                <View style={styles.body}>
                  <View style={styles.top}>
                    <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
                    {unread && <View style={styles.dot} accessibilityLabel="Unread" />}
                    <Text style={styles.time}>{ageOf(item.updatedAt, Date.now())}</Text>
                  </View>
                  <View style={styles.top}>
                    {status === ChatStatus.Working ? <Alive /> : null}
                    <Text style={[styles.last, status === ChatStatus.NeedsYou && styles.asks]} numberOfLines={1}>{relativeTo(item.cwd, line)}</Text>
                  </View>
                  <Text style={styles.meta} numberOfLines={1}>{[who.name.toLowerCase(), item.project, item.offline ? 'offline' : ''].filter(Boolean).join(' · ')}</Text>
                </View>
              </Pressable>
            </SwipeRow>
          );
        }}
      />
      {flow.step === Step.Menu && target && <ChatMenuSheet title={target.title} onRename={() => setFlow(chosen(target.id, Step.Rename))} onDelete={() => setFlow(chosen(target.id, Step.Delete))} onClose={close} />}
      {flow.step === Step.Rename && target && <RenameSheet current={target.title} failure={failure} onSave={rename} onClose={close} />}
      {flow.step === Step.Delete && target && <DeleteSheet title={target.title} failure={failure} onDelete={remove} onClose={close} />}
      {importing && <ImportSheet onClose={() => setImporting(false)} onOpen={onPick} />}
    </>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.gutter, paddingBottom: space.s8 },
  scope: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s3, paddingBottom: space.s1 },
  fill: { flex: 1 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingBottom: space.s3 },
  import: { width: TAP + space.s1, height: TAP + space.s1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: color.input },
  none: { ...type.body, color: color.text3, textAlign: 'center', padding: space.s6 },
  selected: { backgroundColor: color.card },
  row: { flexDirection: 'row', gap: space.s3, paddingVertical: space.s3, minHeight: TAP + space.s8, backgroundColor: color.panel },
  body: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  dot: { marginLeft: space.s2, width: space.s2, height: space.s2, borderRadius: radius.full, backgroundColor: color.accent },
  title: { ...type.body, fontFamily: face.strong, flex: 1 },
  time: { ...type.small, color: color.text3 },
  last: { ...type.body, color: color.text2, flex: 1 },
  asks: { color: color.statusInk },
  alive: { justifyContent: 'center' },
  group: { ...type.small, color: color.text3, paddingTop: space.s4, paddingBottom: space.s1 },
  meta: { ...type.small, color: color.text3 }
});
