import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { applyEvent } from '../state/thread';
import { useTransport } from '../transport/context';
import type { Item } from '../transport/types';
import { color, space } from '../theme';
import { Composer } from './Composer';
import { Row } from './Row';

export function ThreadView({ id, onTitle }: { id: string; onTitle?: (title: string) => void }) {
  const transport = useTransport();
  const [items, setItems] = useState<Item[]>([]);
  const list = useRef<FlatList<Item>>(null);

  useEffect(() => {
    setItems([]);
    onTitle && transport.listThreads().then((threads) => onTitle(threads.find((t) => t.id === id)?.title ?? ''));
    transport.history(id).then(setItems);

    return transport.watch(id, (event) => setItems((current) => applyEvent(current, event)));
  }, [transport, id]);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(_, index) => String(index)}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: space.s3 }} />}
        renderItem={({ item }) => <Row item={item} />}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
      />
      <Composer onSend={(text) => transport.send(id, text)} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  list: { padding: space.s4 }
});
