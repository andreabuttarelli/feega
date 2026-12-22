import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { firstOf, rememberFirst } from '../state/first-message';
import { applyEvent, withFirst } from '../state/thread';
import { useTransport } from '../transport/context';
import { EventKind, ItemKind, type Item, type Queued, type Thread } from '../transport/types';
import { color, font, radius, space } from '../theme';
import { Composer } from './Composer';
import { Row } from './Row';

export const NEW_CHAT = 'new';

type Props = { id: string; onThread?: (thread: Thread) => void; onNeedsYou?: (needsYou: boolean) => void };

export function ThreadView({ id, onThread, onNeedsYou }: Props) {
  const transport = useTransport();
  const [items, setItems] = useState<Item[]>([]);
  const [working, setWorking] = useState(false);
  const [queue, setQueue] = useState<Queued[]>([]);
  const list = useRef<FlatList<Item>>(null);
  const screen = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);

  useEffect(() => {
    if (id === NEW_CHAT) {
      return;
    }

    setItems([]);
    onThread && transport.listThreads().then((threads) => {
      const found = threads.find((t) => t.id === id);
      found && onThread(found);
    });
    transport.history(id).then((history) => setItems(withFirst(history, firstOf(id))));

    return transport.watch(id, (event) => {
      event.kind === EventKind.Working && setWorking(event.working);
      event.kind === EventKind.Queue && setQueue(event.queue);
      event.kind === EventKind.Finished && setWorking(false);
      setItems((current) => applyEvent(current, event));
    });
  }, [transport, id]);

  useEffect(() => {
    onNeedsYou?.(items.some((item) => item.kind === ItemKind.Permission));
  }, [items]);

  const answer = (permission: string, option: string | null) => {
    setItems((current) => applyEvent(current, { kind: EventKind.Answered, id: permission }));
    transport.answer(id, permission, option);
  };

  const send = (text: string) => {
    if (id === NEW_CHAT) {
      setItems([{ kind: ItemKind.User, text }]);
      setWorking(true);
      transport.start(text).then((created) => (rememberFirst(created, text), router.replace(`/thread/${created}`)),(error) => setItems((current) => applyEvent(current, { kind: EventKind.Failed, text: String(error.message ?? error) })));

      return;
    }

    working || setItems((current) => applyEvent(current, { kind: EventKind.Said, text }));
    transport.send(id, text);
  };

  return (
    <View ref={screen} style={styles.screen} onLayout={() => screen.current?.measureInWindow((_x: number, y: number) => setTop(y))}>
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={top}>
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(_, index) => String(index)}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: space.s3 }} />}
        renderItem={({ item }) => <Row item={item} onAnswer={answer} />}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        onLayout={() => list.current?.scrollToEnd({ animated: false })}
        keyboardDismissMode="interactive"
      />
      {queue.map((row) => (
        <View key={row.id} style={styles.queued}>
          <Text style={styles.queuedText} numberOfLines={1}>{row.text}</Text>
          <Text style={styles.queuedState}>{row.atNextStep ? 'Next step' : 'Queued'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove queued message" onPress={() => transport.unqueue(id, row.id)}>
            <Text style={styles.queuedState}>Remove</Text>
          </Pressable>
        </View>
      ))}
      <Composer onSend={send} onStop={() => transport.stop(id)} working={working} placeholder={working ? 'Add a message for the agent' : undefined} />
    </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  list: { padding: space.s4 },
  queued: { flexDirection: 'row', alignItems: 'center', gap: space.s2, marginHorizontal: space.s2, marginBottom: 4, paddingHorizontal: space.s3, height: 32, borderRadius: radius.md, backgroundColor: color.input },
  queuedText: { flex: 1, color: color.text2, fontSize: font.md },
  queuedState: { color: color.text3, fontSize: font.sm }
});
