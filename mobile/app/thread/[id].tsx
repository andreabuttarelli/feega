import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ChatStatus } from '../../src/state/status';
import type { Thread } from '../../src/transport/types';
import { color } from '../../src/theme';
import { ThreadHeader } from '../../src/ui/ThreadHeader';
import { ThreadView } from '../../src/ui/ThreadView';
import { useOpenChat } from '../../src/ui/use-open-chat';

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [thread, setThread] = useState<Thread | null>(null);
  const [status, setStatus] = useState(ChatStatus.Idle);
  useOpenChat(id === 'new' ? null : id);

  return (
    <>
      <Stack.Screen options={{ title: '', headerTitle: () => <ThreadHeader id={id} thread={thread} status={status} /> }} />
      <View style={styles.screen}>
        <ThreadView id={id} onThread={setThread} onStatus={setStatus} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel }
});
