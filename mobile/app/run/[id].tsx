import { Stack, useLocalSearchParams } from 'expo-router';
import { RunScreen } from '../../src/ui/RunScreen';

export default function RunRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <>
      <Stack.Screen options={{ title: 'Worktree run', headerTitleStyle: { fontFamily: 'BdoGrotesk-Semibold' } }} />
      <RunScreen id={id} />
    </>
  );
}
