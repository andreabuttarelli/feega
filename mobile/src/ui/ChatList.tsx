import { Download } from 'lucide-react-native';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ageOf } from '../age';
import { useApp } from '../app-state';
import { KeptStatus, deleteKept, keptUuidOf } from '../cloud/kept-chats';
import { keptUuidOfChat, mergeKept } from '../cloud/kept-list';
import { useKeptGroups } from '../cloud/use-kept';
import { Step, back, begin, chosen, deleting, type Flow } from '../state/chat-actions';
import { arranged, folded, type ListEntry } from '../state/chat-rail';
import { homeOf, type HomeRow } from '../state/home-chats';
import { joinedSince } from '../state/joined';
import { matching, withUnstarted } from '../state/project-rows';
import { NEW_CHAT } from '../state/speaker';
import { relativeTo } from '../state/project-path';
import { isUnread } from '../state/seen';
import { ChatStatus, LABEL } from '../state/status';
import { TAP, color, face, radius, space, type } from '../theme';
import { useTransport } from '../transport/context';
import type { Proposal, Rail, Thread } from '../transport/types';
import { ChatMenuSheet, DeleteSheet, RenameSheet } from './ChatSheets';
import { HomeEmpty } from './HomeEmpty';
import { QuietLine } from './QuietLine';
import { SearchField } from './kit/Inputs';
import { ImportSheet } from './ImportSheet';
import { PhoneChatRow } from './PhoneChatRow';
import { RowInView, useRowsInView } from './on-screen';
import { ProjectFace } from './ProjectFace';
import { useLooks } from './use-looks';
import { useProjectList } from './use-projects';
import { StatusBanner } from './StatusBanner';
import { SwipeRow } from './SwipeRow';
import { useSeen } from './use-seen';
import { useUnstarted } from './use-unstarted';
import { rememberVoices, useTeam } from './use-team';
import { useWork, useWorkActions } from './use-work';

const LIST_POLL_MS = 4000;
const RAIL_WAIT_MS = 1500;
const LIST_WATCH_POLL_MS = 30_000;
const FADE_IN_MS = 250;
const SETTLE_MS = 500;
const DELETE_FAILED = 'Could not delete chat.';
const FACE = 52;
const ROW_MIN = 84;
export const TIGHT_ROW = 68;

const message = (error: unknown): string => String((error as Error)?.message ?? error);

export enum ListLook {
  Panel = 'panel',
  Home = 'home'
}

export enum RowGap {
  Roomy = 'roomy',
  Tight = 'tight'
}

type Props = { selected: string | null; onPick: (id: string) => void; onStart?: (project: string) => void; onJoined?: (thread: Thread) => void; look?: ListLook; query?: string; inset?: number; ground?: string; gap?: RowGap };

const labelOf = (row: HomeRow, unread: boolean): string => `${[row.thread.title, row.thread.project].filter(Boolean).join(', ')}, ${LABEL[row.status]}${unread ? ', unread' : ''}. ${row.line}`;

export function ChatList({ selected, onPick, onStart, onJoined, look = ListLook.Panel, query: given, inset = space.s4, ground = color.panel, gap = RowGap.Roomy }: Props) {
  const spacing = gap === RowGap.Tight ? styles.tight : null;
  const transport = useTransport();
  const { project, api, connected } = useApp();
  const { projects: listed } = useProjectList();
  const { groups, refresh: refreshKept } = useKeptGroups(listed);
  const [machine, setMachine] = useState<Thread[]>([]);
  const [rail, setRail] = useState<Rail | null>(null);
  const [railOverdue, setRailOverdue] = useState(false);
  const [heard, setHeard] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const waveDrawn = useRef(false);
  const drewWave = useCallback(() => void (waveDrawn.current = true), []);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const all = useMemo(() => mergeKept(machine, groups), [machine, groups]);
  const [typed, setTyped] = useState('');
  const [flow, setFlow] = useState<Flow>(begin);
  const [swiped, setSwiped] = useState<string | null>(null);
  const [failure, setFailure] = useState('');
  const [importing, setImporting] = useState(false);
  const known = useRef<Thread[] | null>(null);
  const joined = useRef(onJoined);
  joined.current = onJoined;
  const seen = useSeen(all);
  const inView = useRowsInView();
  const query = given ?? typed;
  const panel = look === ListLook.Panel;

  const apply = useCallback((threads: Thread[], next?: Rail | null) => {
    const fresh = joinedSince(known.current, threads);
    known.current = threads;
    rememberVoices(threads);
    setMachine(threads);
    setHeard(true);
    next && setRail(next);
    fresh && joined.current?.(fresh);
  }, []);

  const read = useCallback(() => {
    void transport.proposals().then(setProposals, () => undefined);
    void refreshKept();

    return transport.listThreads().then((threads) => apply(threads), () => undefined);
  }, [transport, refreshKept, apply]);

  useEffect(() => {
    setHeard(false);
    const stop = transport.watchThreads?.((list) => apply(list.threads, list.rail));

    return () => stop?.();
  }, [transport, apply]);

  useEffect(() => {
    const timer = setTimeout(() => setRailOverdue(true), RAIL_WAIT_MS);

    return () => clearTimeout(timer);
  }, []);

  const watched = Boolean(transport.watchThreads) && rail !== null;

  useEffect(() => {
    void read();
  }, [read]);

  useEffect(() => {
    const timer = setInterval(read, watched ? LIST_WATCH_POLL_MS : LIST_POLL_MS);

    return () => clearInterval(timer);
  }, [read, watched]);

  const projects = useMemo(() => all.map((thread) => thread.project), [all]);
  const looks = useLooks(projects);
  const { speak } = useTeam();
  const unstarted = useUnstarted(all, Boolean(onStart));
  const rows = useMemo(() => withUnstarted(homeOf(all, proposals, project, query), matching(unstarted, project, query)), [all, proposals, project, query, unstarted]);
  const saved = rows.some((row) => row.thread.offline);
  const awaitingRail = Boolean(transport.watchThreads) && rail === null && !railOverdue && !saved;
  const [olderShown, setOlderShown] = useState(false);
  const { entries, olderChats } = useMemo((): { entries: ListEntry[]; olderChats: number } => {
    if (awaitingRail) {
      return { entries: [], olderChats: 0 };
    }
    if (query.trim() !== '' || rail === null) {
      return { entries: rows.map((row) => ({ kind: 'chat', row, pinned: false })), olderChats: 0 };
    }
    const split = folded(arranged([...rows].sort((a, b) => b.thread.updatedAt - a.thread.updatedAt), rail), Date.now());

    return olderShown ? { entries: [...split.recent, ...split.older], olderChats: 0 } : { entries: split.recent, olderChats: split.olderChats };
  }, [rows, rail, query, olderShown, awaitingRail]);
  useLayoutEffect(() => {
    if (!waveDrawn.current || entries.length === 0) {
      return;
    }

    waveDrawn.current = false;
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: FADE_IN_MS, useNativeDriver: true }).start();
  }, [entries.length, fade]);

  const target = all.find((thread) => thread.id === flow.chat);
  const close = () => (setFlow(back()), setFailure(''), setSwiped(null));

  const rename = async (title: string) => {
    if (!target) {
      return;
    }

    try {
      await transport.rename(target.id, title);
      setMachine((current) => current.map((thread) => (thread.id === target.id ? { ...thread, title } : thread)));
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
      const direct = keptUuidOf(id);
      const keptId = direct ?? keptUuidOfChat(groups, id);
      if (keptId) {
        const client = api();
        if (!client) {
          throw new Error(DELETE_FAILED);
        }

        const reply = await deleteKept(client, keptId);
        if (reply.status !== KeptStatus.Ok) {
          throw new Error(DELETE_FAILED);
        }
      }

      if (!direct) {
        await transport.remove(id);
        setMachine((current) => current.filter((thread) => thread.id !== id));
      }

      close();
      setTimeout(read, SETTLE_MS);
    } catch (error) {
      setFailure(message(error));
    }
  };

  const tools = (
    <View style={styles.tools}>
      <View style={styles.search}>
        <View style={styles.fill}>
          <SearchField value={typed} onChange={setTyped} placeholder="Search chats" />
        </View>
        <Pressable style={styles.import} onPress={() => setImporting(true)} accessibilityRole="button" accessibilityLabel="Import conversation">
          <Download size={20} color={color.text} />
        </Pressable>
      </View>
      <StatusBanner />
    </View>
  );

  const renderRow = (row: HomeRow, background: string) => {
    const item = row.thread;
    if (row.unstarted) {
      return (
        <Pressable style={[styles.row, spacing, { backgroundColor: background }]} onPress={() => onStart?.(item.project)} accessibilityRole="button" accessibilityLabel={`${NEW_CHAT.name}, ${item.project}. ${row.line}`}>
          <PhoneChatRow row={row} speaker={NEW_CHAT} unread={false} inView={inView} />
        </Pressable>
      );
    }

    const unread = isUnread(item, seen);

    return (
      <SwipeRow name={item.title} ground={background} open={swiped === item.id} onOpen={() => setSwiped(item.id)} onClose={() => swiped === item.id && setSwiped(null)} onRename={() => setFlow(chosen(item.id, Step.Rename))} onDelete={() => setFlow(chosen(item.id, Step.Delete))}>
        <Pressable
          style={[styles.row, spacing, { backgroundColor: background }, selected === item.id && styles.selected]}
          onPress={() => (swiped ? setSwiped(null) : onPick(item.id))}
          onLongPress={() => setFlow(chosen(item.id))}
          accessibilityRole="button"
          accessibilityLabel={panel ? labelOf(row, unread) : `${speak(item).name}, ${labelOf(row, unread)}`}
        >
          {panel ? (
            <>
              {looks[item.project] ? <RowInView id={item.id} rows={inView}><ProjectFace look={looks[item.project]} size={FACE} status={row.status} /></RowInView> : <View style={{ width: FACE, height: FACE }} />}
              <View style={styles.body}>
                <View style={styles.head}>
                  <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
                  {unread && <View style={styles.dot} accessibilityLabel="Unread" />}
                  <Text style={styles.time}>{ageOf(item.updatedAt, Date.now())}</Text>
                </View>
                <Text style={styles.line} numberOfLines={1}>{relativeTo(item.cwd, row.line)}</Text>
              </View>
            </>
          ) : (
            <PhoneChatRow row={row} speaker={speak(item)} unread={unread} inView={inView} />
          )}
        </Pressable>
      </SwipeRow>
    );
  };

  return (
    <>
      <Animated.View style={[styles.fill, { opacity: fade }]}>
      <FlatList
        style={styles.fill}
        data={entries}
        keyExtractor={(entry) => (entry.kind === 'group' ? `group:${entry.id}` : entry.row.thread.id)}
        onViewableItemsChanged={inView.onViewableItemsChanged}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.list, { paddingBottom: inset }]}
        ListHeaderComponent={
          <>
            {panel ? tools : null}
            {rows.length > 0 && !(panel && connected) ? <QuietLine /> : null}
          </>
        }
        ListFooterComponent={
          olderChats > 0 ? (
            <Pressable style={styles.older} onPress={() => setOlderShown(true)} accessibilityRole="button">
              <Text style={styles.olderText}>{olderChats} older {olderChats === 1 ? 'chat' : 'chats'}</Text>
            </Pressable>
          ) : undefined
        }
        ListEmptyComponent={olderChats > 0 ? undefined : query.trim() !== '' ? <Text style={styles.none}>No chats match "{query.trim()}".</Text> : <HomeEmpty listed={heard && !awaitingRail} onDrawn={drewWave} />}
        renderItem={({ item: entry, index }) => {
          const label = entry.pinned && index === 0 ? <Text style={styles.sectionLabel}>pinned</Text> : null;
          if (entry.kind === 'group') {
            return (
              <>
                {label}
                <View style={styles.group}>
                  <Text style={styles.groupName} numberOfLines={1} accessibilityRole="header">{entry.name}</Text>
                  {entry.rows.map((row) => (
                    <Fragment key={row.thread.id}>{renderRow(row, color.card)}</Fragment>
                  ))}
                </View>
              </>
            );
          }

          return (
            <>
              {label}
              {renderRow(entry.row, ground)}
            </>
          );
        }}
      />
      </Animated.View>
      {flow.step === Step.Menu && target && <ChatMenuSheet title={target.title} onRename={() => setFlow(chosen(target.id, Step.Rename))} onDelete={() => setFlow(chosen(target.id, Step.Delete))} onClose={close} />}
      {flow.step === Step.Rename && target && <RenameSheet current={target.title} failure={failure} onSave={rename} onClose={close} />}
      {flow.step === Step.Delete && target && <DeleteSheet title={target.title} failure={failure} onDelete={remove} onClose={close} />}
      {importing && <ImportSheet onClose={() => setImporting(false)} onOpen={onPick} />}
    </>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.gutter, paddingBottom: space.s4, flexGrow: 1 },
  fill: { flex: 1 },
  tools: { gap: space.s2, paddingBottom: space.s3 },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  import: { width: TAP + space.s1, height: TAP + space.s1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: color.input },
  none: { ...type.body, color: color.text3, textAlign: 'center', padding: space.s6 },
  older: { minHeight: TAP, alignItems: 'center', justifyContent: 'center' },
  olderText: { ...type.small, color: color.text3 },
  sectionLabel: { ...type.small, color: color.text3, paddingHorizontal: space.s2, paddingTop: space.s2, paddingBottom: space.s1 },
  group: { backgroundColor: color.card, borderRadius: radius.lg, overflow: 'hidden', marginHorizontal: -space.s3, paddingHorizontal: space.s3, marginBottom: space.s2 },
  groupName: { ...type.small, color: color.text3, paddingHorizontal: space.s2, paddingTop: space.s3, paddingBottom: space.s1 },
  selected: { backgroundColor: color.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s4, minHeight: ROW_MIN, paddingVertical: space.s2, backgroundColor: color.panel },
  tight: { minHeight: TIGHT_ROW },
  body: { flex: 1, minWidth: 0, gap: space.s1 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: space.s2 },
  title: { ...type.body, fontFamily: face.strong, color: color.bright, flex: 1 },
  dot: { width: space.s2, height: space.s2, borderRadius: radius.full, backgroundColor: color.accent },
  time: { ...type.small, color: color.text3 },
  line: { ...type.body, color: color.text2 }
});
