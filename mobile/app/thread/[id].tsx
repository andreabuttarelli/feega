import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Thread } from '../../src/transport/types';
import { color } from '../../src/theme';
import { ThreadHeader } from '../../src/ui/ThreadHeader';
import { ThreadView } from '../../src/ui/ThreadView';

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [thread, setThread] = useState<Thread | null>(null);
  const [needsYou, setNeedsYou] = useState(false);

  return (
    <>
      <Stack.Screen options={{ title: '', headerTitle: () => <ThreadHeader id={id} thread={thread} needsYou={needsYou} /> }} />
      <View style={styles.screen}>
        <ThreadView id={id} onThread={setThread} onNeedsYou={setNeedsYou} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel }
});
