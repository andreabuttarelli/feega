import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { firstOf, rememberFirst } from '../state/first-message';
import { ChatDetail, shown, type Row as ThreadRow } from '../state/detail';
import { follows } from '../state/follow';
import { Reveal, revealOf } from '../state/keyboard-reveal';
import type { Choice } from '../state/new-chat';
import { applyEvent, withFirst } from '../state/thread';
import { useTransport } from '../transport/context';
import { EventKind, ItemKind, type Item, type Queued, type Thread } from '../transport/types';
import { color, font, radius, space } from '../theme';
import { AgentsSheet } from './AgentsSheet';
import { ChatBar } from './ChatBar';
import { Composer } from './Composer';
import { NewChatSheet } from './NewChatSheet';
import { ChangesChip } from './ChangesChip';
import { ItemRow } from './rows/registry';
import { RowContext } from './rows/env';
import { ThreadMenu } from './ThreadMenu';
import { useDetail } from './use-detail';

export const NEW_CHAT = 'new';

let lastChoice: string | null = null;

const REVEAL_DELAY_MS = 120;

type Props = { id: string; onThread?: (thread: Thread) => void; onNeedsYou?: (needsYou: boolean) => void };

export function ThreadView({ id, onThread, onNeedsYou }: Props) {
  const transport = useTransport();
  const [items, setItems] = useState<Item[]>([]);
  const [working, setWorking] = useState(false);
  const [queue, setQueue] = useState<Queued[]>([]);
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
    transport.listThreads().then((threads) => {
      const found = threads.find((t) => t.id === id);
      found && (setInfo(found), onThread?.(found));
    });
    transport.history(id).then((history) => setItems(withFirst(history, firstOf(id))));

    return transport.watch(id, (event) => {
      event.kind === EventKind.Working && setWorking(event.working);
      event.kind === EventKind.Queue && setQueue(event.queue);
      event.kind === EventKind.Finished && setWorking(false);
      setItems((current) => applyEvent(current, event));
    });
  }, [transport, id]);

  const waiting = items.filter((item) => item.kind === ItemKind.Permission).length;
  const waitingBefore = useRef(0);
  const keyboardOpen = useRef(false);

  const reveal = (before: number) => {
    const how = revealOf({ waiting, before, keyboard: keyboardOpen.current });
    how === Reveal.CloseKeyboardAndScroll && Keyboard.dismiss();
    if (how !== Reveal.None) {
      following.current = true;
      setTimeout(() => list.current?.scrollToEnd({ animated: true }), REVEAL_DELAY_MS);
    }
  };

  useEffect(() => {
    onNeedsYou?.(waiting > 0);
    reveal(waitingBefore.current);
    waitingBefore.current = waiting;
  }, [waiting]);

  useEffect(() => {
    const opening = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => ((keyboardOpen.current = true), reveal(waitingBefore.current)));
    const closing = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => (keyboardOpen.current = false));

    return () => (opening.remove(), closing.remove());
  }, [waiting]);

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
    if (id === NEW_CHAT) {
      setItems([{ kind: ItemKind.User, text }]);
      setWorking(true);
      transport.start(text, target?.target).then((created) => (rememberFirst(created, text), router.replace(`/thread/${created}`)),(error) => setItems((current) => applyEvent(current, { kind: EventKind.Failed, text: String(error.message ?? error) })));

      return;
    }

    working || setItems((current) => applyEvent(current, { kind: EventKind.Said, text }));
    transport.send(id, text).catch((error) => setItems((current) => applyEvent(current, { kind: EventKind.Failed, text: String(error.message ?? error) })));
  };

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
      {queue.map((row) => (
        <View key={row.id} style={styles.queued}>
          <Text style={styles.queuedText} numberOfLines={1}>{row.text}</Text>
          <Text style={styles.queuedState}>{row.atNextStep ? 'Next step' : 'Queued'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove queued message" onPress={() => transport.unqueue(id, row.id)}>
            <Text style={styles.queuedState}>Remove</Text>
          </Pressable>
        </View>
      ))}
      <Composer bar={<ChatBar thread={id === NEW_CHAT ? null : id} info={info} target={target} onPickAgent={() => setPicking(true)} />} tools={<ThreadMenu />} onSend={send} onStop={() => transport.stop(id)} working={working} placeholder={working ? 'Add a message for the agent' : undefined} />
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
  queued: { flexDirection: 'row', alignItems: 'center', gap: space.s2, marginHorizontal: space.s2, marginBottom: 4, paddingHorizontal: space.s3, height: 32, borderRadius: radius.md, backgroundColor: color.input },
  queuedText: { flex: 1, color: color.text2, fontSize: font.md },
  queuedState: { color: color.text3, fontSize: font.sm }
});
