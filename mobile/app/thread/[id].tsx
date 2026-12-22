import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Thread } from '../../src/transport/types';
import { color, space } from '../../src/theme';
import { ThreadHeader } from '../../src/ui/ThreadHeader';
import { ThreadView } from '../../src/ui/ThreadView';

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [thread, setThread] = useState<Thread | null>(null);
  const [needsYou, setNeedsYou] = useState(false);

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <View style={styles.screen}>
        <View style={styles.header}>
          <ThreadHeader thread={thread} needsYou={needsYou} />
        </View>
        <ThreadView id={id} onThread={setThread} onNeedsYou={setNeedsYou} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  header: { paddingHorizontal: space.s4, paddingBottom: space.s2 }
});
