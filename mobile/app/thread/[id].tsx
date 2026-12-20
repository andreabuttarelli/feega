import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ThreadView } from '../../src/ui/ThreadView';

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [title, setTitle] = useState('');

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ThreadView id={id} onTitle={setTitle} />
    </>
  );
}
