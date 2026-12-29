import { Download } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ageOf } from '../age';
import { useApp } from '../app-state';
import { Step, back, begin, chosen, deleting, type Flow } from '../state/chat-actions';
import { homeOf, type HomeRow } from '../state/home-chats';
import type { Looks } from '../../../packages/faces/src';
import { relativeTo } from '../state/project-path';
import { isUnread } from '../state/seen';
import { ChatStatus, LABEL } from '../state/status';
import { TAP, color, face, radius, space, type } from '../theme';
import { useTransport } from '../transport/context';
import type { Proposal, Thread } from '../transport/types';
import { ChatMenuSheet, DeleteSheet, RenameSheet } from './ChatSheets';
import { HomeEmpty } from './HomeEmpty';
import { SearchField } from './kit/Inputs';
import { ImportSheet } from './ImportSheet';
import { RowInView, useRowsInView } from './on-screen';
import { ProjectFace } from './ProjectFace';
import { useLooks } from './use-looks';
import { StatusBanner } from './StatusBanner';
import { SwipeRow } from './SwipeRow';
import { useSeen } from './use-seen';
import { useWork, useWorkActions } from './use-work';

const LIST_POLL_MS = 4000;
const SETTLE_MS = 500;
const FACE = 52;
const TOP_FACE = 72;
const TOP_WIDTH = 104;
const ROW_MIN = 84;

const message = (error: unknown): string => String((error as Error)?.message ?? error);

export enum ListLook {
  Panel = 'panel',
  Home = 'home'
}

type Props = { selected: string | null; onPick: (id: string) => void; look?: ListLook; query?: string; inset?: number };

const labelOf = (row: HomeRow, unread: boolean): string => `${row.thread.title}, ${row.thread.project}, ${LABEL[row.status]}${unread ? ', unread' : ''}. ${row.line}`;

function TopRow({ top, looks, onPick }: { top: HomeRow[]; looks: Looks; onPick: (id: string) => void }) {
  if (top.length === 0) {
    return <View style={styles.clear} />;
  }

  return (
    <View style={styles.top}>
      {top.map((row) => (
        <Pressable key={row.thread.id} style={styles.topItem} onPress={() => onPick(row.thread.id)} accessibilityRole="button" accessibilityLabel={labelOf(row, false)}>
          {looks[row.thread.project] ? <ProjectFace look={looks[row.thread.project]} size={TOP_FACE} status={row.status} /> : <View style={{ width: TOP_FACE, height: TOP_FACE }} />}
          <Text style={styles.topName} numberOfLines={2}>{row.thread.title}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ChatList({ selected, onPick, look = ListLook.Panel, query: given, inset = space.s4 }: Props) {
  const transport = useTransport();
  const { project } = useApp();
  const [all, setAll] = useState<Thread[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [typed, setTyped] = useState('');
  const [flow, setFlow] = useState<Flow>(begin);
  const [swiped, setSwiped] = useState<string | null>(null);
  const [failure, setFailure] = useState('');
  const [importing, setImporting] = useState(false);
  const seen = useSeen(all);
  const inView = useRowsInView();
  const query = given ?? typed;
  const panel = look === ListLook.Panel;

  const read = useCallback(() => {
    void transport.proposals().then(setProposals, () => undefined);

    return transport.listThreads().then(setAll, () => undefined);
  }, [transport]);

  useEffect(() => {
    void read();
    const timer = setInterval(read, LIST_POLL_MS);

    return () => clearInterval(timer);
  }, [read]);

  const searching = given !== undefined;
  const projects = useMemo(() => all.map((thread) => thread.project), [all]);
  const looks = useLooks(projects);
  const found = useMemo(() => homeOf(all, proposals, project, query), [all, proposals, project, query]);
  const home = searching ? { top: [], rows: [...found.top, ...found.rows] } : found;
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

  return (
    <>
      <FlatList
        style={styles.fill}
        data={home.rows}
        keyExtractor={(row) => row.thread.id}
        onViewableItemsChanged={inView.onViewableItemsChanged}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.list, { paddingBottom: inset }]}
        ListHeaderComponent={panel ? tools : <TopRow top={home.top} looks={looks} onPick={onPick} />}
        ListEmptyComponent={home.top.length > 0 ? undefined : query.trim() !== '' ? <Text style={styles.none}>No chats match "{query.trim()}".</Text> : <HomeEmpty />}
        renderItem={({ item: row }) => {
          const item = row.thread;
          const unread = isUnread(item, seen);

          return (
            <SwipeRow name={item.title} open={swiped === item.id} onOpen={() => setSwiped(item.id)} onClose={() => swiped === item.id && setSwiped(null)} onRename={() => setFlow(chosen(item.id, Step.Rename))} onDelete={() => setFlow(chosen(item.id, Step.Delete))}>
              <Pressable
                style={[styles.row, selected === item.id && styles.selected]}
                onPress={() => (swiped ? setSwiped(null) : onPick(item.id))}
                onLongPress={() => setFlow(chosen(item.id))}
                accessibilityRole="button"
                accessibilityLabel={labelOf(row, unread)}
              >
                {looks[item.project] ? <RowInView id={item.id} rows={inView}><ProjectFace look={looks[item.project]} size={FACE} status={row.status} /></RowInView> : <View style={{ width: FACE, height: FACE }} />}
                <View style={styles.body}>
                  <View style={styles.head}>
                    <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
                    {unread && <View style={styles.dot} accessibilityLabel="Unread" />}
                    <Text style={styles.time}>{ageOf(item.updatedAt, Date.now())}</Text>
                  </View>
                  <Text style={styles.line} numberOfLines={1}>{relativeTo(item.cwd, row.line)}</Text>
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
  list: { paddingHorizontal: space.gutter, paddingBottom: space.s4, flexGrow: 1 },
  fill: { flex: 1 },
  tools: { gap: space.s2, paddingBottom: space.s3 },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  import: { width: TAP + space.s1, height: TAP + space.s1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: color.input },
  none: { ...type.body, color: color.text3, textAlign: 'center', padding: space.s6 },
  selected: { backgroundColor: color.card },
  top: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: space.s6, paddingBottom: space.s4 },
  clear: { height: space.s6 },
  topItem: { width: TOP_WIDTH, alignItems: 'center', gap: space.s2, minHeight: TAP },
  topName: { ...type.small, color: color.text2, maxWidth: TOP_WIDTH, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s4, minHeight: ROW_MIN, paddingVertical: space.s2, backgroundColor: color.panel },
  body: { flex: 1, minWidth: 0, gap: space.s1 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: space.s2 },
  title: { ...type.body, fontFamily: face.strong, color: color.bright, flex: 1 },
  dot: { width: space.s2, height: space.s2, borderRadius: radius.full, backgroundColor: color.accent },
  time: { ...type.small, color: color.text3 },
  line: { ...type.body, color: color.text2 }
});
