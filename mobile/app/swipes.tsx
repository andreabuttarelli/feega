import { Redirect, useLocalSearchParams } from 'expo-router';

export default function LegacySwipes() {
  const { focus } = useLocalSearchParams<{ focus?: string }>();

  if (focus) {
    return <Redirect href={{ pathname: '/inbox/[id]', params: { id: focus } }} />;
  }

  return <Redirect href="/inbox" />;
}
