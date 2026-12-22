import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { firstOf, rememberFirst } from '../state/first-message';
import { ChatDetail, shown, type Row as ThreadRow } from '../state/detail';
import { follows } from '../state/follow';
import { backgroundOf } from '../state/background';
import { attachOf, withChip, withoutChip, type Context } from '../state/context';
import { useDraft } from '../state/draft-store';
import { afterQueue, injected, type Pending } from '../state/pending';
import { left, rowsOf, withSent } from '../state/queue';
import { Reveal, revealOf } from '../state/keyboard-reveal';
import { applyEvent, withFirst } from '../state/thread';
import { useTransport } from '../transport/context';
import type { Choice } from '../state/new-chat';
import { EventKind, ItemKind, type Item, type Queued, type Subagent, type Thread } from '../transport/types';
import { color, font, radius, space } from '../theme';
import { AgentsSheet } from './AgentsSheet';
import { BackgroundLine } from './BackgroundLine';
import { ChatBar } from './ChatBar';
import { Composer } from './Composer';
import { ContextChips } from './ContextChips';
import { NewChatSheet } from './NewChatSheet';
import { PlusSheet } from './PlusSheet';
import { QueueList } from './QueueList';
import { ChangesChip } from './ChangesChip';
import { ItemRow } from './rows/registry';
import { RowContext } from './rows/env';
import { ThreadMenu } from './ThreadMenu';
import { useDetail } from './use-detail';

export const NEW_CHAT = 'new';

const PENDING_TICK_MS = 500;
const THREADS_POLL_MS = 4000;
const SENDING = 'Sending…';

let lastChoice: string | null = null;

const REVEAL_DELAY_MS = 120;

type Props = { id: string; onThread?: (thread: Thread) => void; onNeedsYou?: (needsYou: boolean) => void };

export function ThreadView({ id, onThread, onNeedsYou }: Props) {
  const transport = useTransport();
  const [items, setItems] = useState<Item[]>([]);
  const [working, setWorking] = useState(false);
  const [queue, setQueue] = useState<Queued[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [chips, setChips] = useState<Context[]>([]);
  const [plus, setPlus] = useState(false);
  const [subagents, setSubagents] = useState<Subagent[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [draft, setDraft] = useDraft(id);
  const waiting = useRef<Queued[]>([]);
  const removed = useRef(new Set<string>());
  const list = useRef<FlatList<ThreadRow>>(null);
  const screen = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);
  const [detail] = useDetail();
  const [info, setInfo] = useState<Thread | null>(null);
  const [target, setTarget] = useState<Choice | null>(null);
  const [picking, setPicking] = useState(id === NEW_CHAT);
  const [managing, setManaging] = useState(false);
  const following = useRef(true);
  useEffect(() => {
    if (id === NEW_CHAT) {
      return;
    }

    setItems([]);
    setQueue([]);
    setPending([]);
    setChips([]);
    waiting.current = [];
    transport.listThreads().then((threads) => {
      const found = threads.find((t) => t.id === id);
      found && (setInfo(found), onThread?.(found));
    });
    transport.history(id).then((history) => setItems(withFirst(history, firstOf(id))));

    return transport.watch(id, (event) => {
      event.kind === EventKind.Working && setWorking(event.working);
      event.kind === EventKind.Finished && setWorking(false);
      if (event.kind === EventKind.Queue) {
        const gone = left(waiting.current, event.queue, removed.current);
        waiting.current = event.queue;
        setQueue(event.queue);
        setPending((current) => afterQueue(current, event.queue));
        gone.length > 0 && setItems((current) => withSent(current, gone));

        return;
      }

      setItems((current) => applyEvent(current, event));
    });
  }, [transport, id]);

  const needing = items.filter((item) => item.kind === ItemKind.Permission).length;
  const keyboardOpen = useRef(false);

  const reveal = () => {
    const how = revealOf({ waiting: needing, keyboard: keyboardOpen.current });
    how === Reveal.CloseKeyboardAndScroll && Keyboard.dismiss();
    if (how !== Reveal.None) {
      following.current = true;
      setTimeout(() => list.current?.scrollToEnd({ animated: true }), REVEAL_DELAY_MS);
    }
  };

  useEffect(() => transport.subagents(setSubagents), [transport]);

  useEffect(() => {
    if (!working || id === NEW_CHAT) {
      return;
    }

    const read = () => transport.listThreads().then(setThreads, () => undefined);
    read();
    const timer = setInterval(read, THREADS_POLL_MS);

    return () => clearInterval(timer);
  }, [transport, id, working]);

  useEffect(() => {
    if (pending.length === 0) {
      return;
    }

    const timer = setInterval(() => {
      const { delivered, waiting: still } = injected(pending, Date.now());
      if (delivered.length === 0) {
        return;
      }

      setPending(still);
      setItems((current) => withSent(current, delivered.map((one) => ({ id: one.local, text: one.text, atNextStep: true }))));
    }, PENDING_TICK_MS);

    return () => clearInterval(timer);
  }, [pending]);

  useEffect(() => {
    onNeedsYou?.(needing > 0);
    reveal();
  }, [needing]);

  useEffect(() => {
    const opening = Keyboard.addListener('keyboardDidShow', () => ((keyboardOpen.current = true), reveal()));
    const closing = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => (keyboardOpen.current = false));

    return () => (opening.remove(), closing.remove());
  }, [needing]);

  const answer = (permission: string, option: string | null) => {
    setItems((current) => applyEvent(current, { kind: EventKind.Answered, id: permission }));
    transport.answer(id, permission, option);
  };

  const rows = useMemo(() => shown(items, detail), [items, detail]);
  const env = useMemo(
    () => ({ detail, lastKey: String(items.length - 1), answer, retry: () => (setItems((current) => applyEvent(current, { kind: EventKind.Retried })), transport.retry(id)), openChat: (chat: string) => router.push(`/thread/${chat}`) }),
    [detail, items.length, transport, id]
  );

  const send = (text: string) => {
    const attach = attachOf(chips);
    setChips([]);
    if (id === NEW_CHAT) {
      setItems([{ kind: ItemKind.User, text }]);
      setWorking(true);
      transport.start(text, target?.target, attach).then((created) => (rememberFirst(created, text), router.replace(`/thread/${created}`)),(error) => setItems((current) => applyEvent(current, { kind: EventKind.Failed, text: String(error.message ?? error) })));

      return;
    }

    working ? setPending((current) => [...current, { local: `local:${Date.now()}:${current.length}`, text, sentAt: Date.now() }]) : setItems((current) => applyEvent(current, { kind: EventKind.Said, text }));
    transport.send(id, text, attach).catch((error) => {
      setPending((current) => current.filter((one) => one.text !== text));
      setItems((current) => applyEvent(current, { kind: EventKind.Failed, text: String(error.message ?? error) }));
    });
  };

  const unqueue = (queued: string) => {
    removed.current.add(queued);
    transport.unqueue(id, queued);
  };

  const waitingRows = [...rowsOf(queue), ...pending.map((one) => ({ id: one.local, text: one.text, when: SENDING, locked: true }))];
  const background = backgroundOf(id, subagents, threads);

  return (
    <View ref={screen} style={styles.screen} onLayout={() => screen.current?.measureInWindow((_x: number, y: number) => setTop(y))}>
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={top}>
      <RowContext.Provider value={env}>
        <FlatList
          ref={list}
          data={rows}
          keyExtractor={(row) => row.key}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: space.s3 }} />}
          renderItem={({ item: row }) => (
            <View style={styles.entry}>
              <ItemRow item={row.item} rowKey={row.key} />
              {row.changes && <ChangesChip diffs={row.changes} />}
            </View>
          )}
          ListFooterComponent={<Text style={styles.working}>{working && detail === ChatDetail.Conversation ? 'Working…' : ''}</Text>}
          onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
            following.current = follows({ offset: contentOffset.y, content: contentSize.height, viewport: layoutMeasurement.height });
          }}
          scrollEventThrottle={64}
          onContentSizeChange={() => following.current && list.current?.scrollToEnd({ animated: true })}
          onLayout={() => list.current?.scrollToEnd({ animated: false })}
          keyboardDismissMode="interactive"
          contentInsetAdjustmentBehavior="automatic"
        />
      </RowContext.Provider>
      <QueueList rows={waitingRows} onEdit={(queued, text) => transport.editQueued(id, queued, text)} onRemove={unqueue} />
      <BackgroundLine items={background} onOpen={(chat) => router.push(`/thread/${chat}`)} onStop={(chat) => transport.stop(chat)} />
      <Composer
        value={draft}
        onChange={setDraft}
        bar={<ChatBar thread={id === NEW_CHAT ? null : id} info={info} target={target} onPickAgent={() => setPicking(true)} />}
        above={<ContextChips chips={chips} onRemove={(chip) => setChips((current) => withoutChip(current, chip))} />}
        tools={<ThreadMenu />}
        onSend={send}
        onStop={() => transport.stop(id)}
        onPlus={() => setPlus(true)}
        working={working}
        placeholder={working ? 'Add a message for the agent' : undefined}
      />
      {plus && <PlusSheet chips={chips} onPick={(chip) => setChips((current) => withChip(current, chip))} onClose={() => setPlus(false)} onOpenChat={(chat) => router.push(`/thread/${chat}`)} />}
    </KeyboardAvoidingView>
    {picking && !managing && (
      <NewChatSheet
        selected={target?.id ?? lastChoice}
        onPick={(choice) => ((lastChoice = choice.id), setTarget(choice), setPicking(false))}
        onManage={() => setManaging(true)}
        onClose={() => (setPicking(false), target === null && id === NEW_CHAT && router.back())}
      />
    )}
    {managing && <AgentsSheet onClose={() => setManaging(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  list: { padding: space.s4 },
  entry: { gap: space.s2 },
  working: { paddingTop: space.s3, color: color.text3, fontSize: font.md },
});
