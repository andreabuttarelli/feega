import { useRouter } from 'expo-router';
import { AppsPanel } from '../src/ui/AppsPanel';
import { Screen } from '../src/ui/kit/Screen';

export default function Apps() {
  const router = useRouter();

  return (
    <Screen title="Connect apps">
      <AppsPanel onSignIn={() => router.push('/login')} />
    </Screen>
  );
}
