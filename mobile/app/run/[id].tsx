import { useLocalSearchParams } from 'expo-router';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { RunScreen } from '../../src/ui/RunScreen';

export default function RunRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <Screen title="worktree run" body={Body.Fixed}>
      <RunScreen id={id} />
    </Screen>
  );
}
