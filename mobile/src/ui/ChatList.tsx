import { Download, Search, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ageOf } from '../age';
import { useApp } from '../app-state';
import { Step, back, begin, chosen, deleting, type Flow } from '../state/chat-actions';
import { listed } from '../state/chat-list';
import { relativeTo } from '../state/project-path';
import { isUnread } from '../state/seen';
import { ChatStatus, LABEL, statusOf } from '../state/status';
import { whoOf } from '../state/who';
import { color, face, font, radius, space } from '../theme';
import { useTransport } from '../transport/context';
import type { Thread } from '../transport/types';
import { Avatar } from './Avatar';
import { BackgroundLine } from './BackgroundLine';
import { ChatMenuSheet, DeleteSheet, RenameSheet } from './ChatSheets';
import { ConnectPrompt } from './ConnectPrompt';
import { ImportSheet } from './ImportSheet';
import { StatusBanner } from './StatusBanner';
import { SwipeRow } from './SwipeRow';
import { useRoster } from './use-crew';
import { useSeen } from './use-seen';
import { useWork, useWorkActions } from './use-work';

const SEARCH_MAX_SCALE = 1.2;
const LIST_POLL_MS = 4000;
const SETTLE_MS = 500;
const TAP = 44;

const message = (error: unknown): string => String((error as Error)?.message ?? error);

type Props = { selected: string | null; onPick: (id: string) => void };

export function ChatList({ selected, onPick }: Props) {
  const transport = useTransport();
  const { project } = useApp();
  const [all, setAll] = useState<Thread[]>([]);
  const [query, setQuery] = useState('');
  const [flow, setFlow] = useState<Flow>(begin);
  const [swiped, setSwiped] = useState<string | null>(null);
  const [failure, setFailure] = useState('');
  const [importing, setImporting] = useState(false);
  const { roster } = useRoster();
  const seen = useSeen(all);
  const work = useWork(all, null);
  const act = useWorkActions();

  const read = useCallback(() => transport.listThreads().then(setAll, () => undefined), [transport]);

  useEffect(() => {
    void read();
    const timer = setInterval(read, LIST_POLL_MS);

    return () => clearInterval(timer);
  }, [read]);

  const rows = useMemo(() => listed(all, project, query), [all, project, query]);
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
      <View style={styles.search}>
        <Search size={16} color={color.text3} />
        <TextInput style={styles.field} maxFontSizeMultiplier={SEARCH_MAX_SCALE} value={query} onChangeText={setQuery} placeholder="Search chats" placeholderTextColor={color.text3} autoCapitalize="none" autoCorrect={false} returnKeyType="search" accessibilityLabel="Search chats" />
        {query !== '' && (
          <Pressable style={styles.clear} onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear search">
            <X size={16} color={color.text2} />
          </Pressable>
        )}
      </View>
      <Pressable style={styles.import} onPress={() => setImporting(true)} accessibilityRole="button" accessibilityLabel="Import conversation">
        <Download size={20} color={color.text} />
      </Pressable>
    </View>
  );

  return (
    <>
      <FlatList
        data={rows}
        keyExtractor={(thread) => thread.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            <StatusBanner />
            {search}
            <BackgroundLine items={work.items} onOpen={act.open} onStop={act.stop} />
          </>
        }
        ListEmptyComponent={
          query.trim() !== '' ? (
            <Text style={styles.none}>No chats match "{query.trim()}".</Text>
          ) : (
            <ConnectPrompt connectedNote="no chats yet. start one in your editor." offlineNote="no computer connected yet. your agents' chats show up here." />
          )
        }
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        renderItem={({ item }) => {
          const who = whoOf(item, roster);
          const status = statusOf({ running: item.running, waiting: item.waiting ?? false });
          const unread = isUnread(item, seen);

          return (
            <SwipeRow name={item.title} open={swiped === item.id} onOpen={() => setSwiped(item.id)} onClose={() => swiped === item.id && setSwiped(null)} onRename={() => setFlow(chosen(item.id, Step.Rename))} onDelete={() => setFlow(chosen(item.id, Step.Delete))}>
              <Pressable
                style={[styles.row, selected === item.id && styles.selected]}
                onPress={() => (swiped ? setSwiped(null) : onPick(item.id))}
                onLongPress={() => setFlow(chosen(item.id))}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}${unread ? ', unread' : ''}`}
              >
                <Avatar name={who.seed} size={40} />
                <View style={styles.body}>
                  <View style={styles.top}>
                    {unread && <View style={styles.dot} accessibilityLabel="Unread" />}
                    <Text style={[styles.title, unread && styles.unreadTitle]} numberOfLines={1}>{item.title}</Text>
                    <Text style={styles.time}>{ageOf(item.updatedAt, Date.now())}</Text>
                  </View>
                  <Text style={status === ChatStatus.Idle ? styles.last : styles.running} numberOfLines={1}>{status === ChatStatus.Idle ? '' : `${LABEL[status]}. `}{relativeTo(item.cwd, item.last)}</Text>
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
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingHorizontal: space.s4, paddingBottom: space.s2 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP, paddingLeft: space.s3, borderRadius: radius.lg, backgroundColor: color.input },
  field: { flex: 1, minHeight: TAP, color: color.text, fontFamily: face.body, fontSize: font.body },
  clear: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  import: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, backgroundColor: color.input },
  none: { color: color.text3, fontFamily: face.body, fontSize: font.sub, textAlign: 'center', padding: space.s6 },
  selected: { backgroundColor: color.card },
  row: { flexDirection: 'row', gap: space.s3, padding: space.s4, minHeight: 72, backgroundColor: color.panel },
  body: { flex: 1, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  dot: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: color.online },
  title: { color: color.text, fontFamily: face.strong, fontSize: 15, flex: 1 },
  unreadTitle: { color: color.text },
  time: { color: color.text3, fontFamily: face.body, fontSize: 12 },
  last: { color: color.text2, fontFamily: face.body, fontSize: 14 },
  running: { color: color.statusInk, fontFamily: face.body, fontSize: 14 },
  meta: { color: color.text3, fontFamily: face.mono, fontSize: 11 },
  sep: { height: 1, backgroundColor: color.divider, marginLeft: 68 }
});
