import '../src/random';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Gate, gateOf, landingOf } from '../src/gate';
import { AppStateProvider, Phase, useApp } from '../src/app-state';
import { BillingProvider } from '../src/purchases/billing';
import { color } from '../src/theme';

function Routes() {
  const { phase, onboarded, session, demo, connected, linked } = useApp();
  if (phase === Phase.Loading) {
    return null;
  }

  const gate = gateOf({ onboarded, signedIn: session !== null, demo, paired: connected, machines: linked.length });

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.panel } }}>
      <Stack.Screen name="auth/callback" />
      <Stack.Protected guard={gate === Gate.Onboarding}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={gate === Gate.Start}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Screen name="connect" />
      <Stack.Protected guard={gate === Gate.App || gate === Gate.Pick}>
        <Stack.Screen name="settings" />
        <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
        <Stack.Screen name="delete-account" />
      </Stack.Protected>
      <Stack.Protected guard={gate === Gate.App} redirectTo={landingOf(gate)}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="thread/[id]" />
        <Stack.Screen name="run/[id]" />
        <Stack.Screen name="page" options={{ presentation: 'fullScreenModal' }} />
      </Stack.Protected>
    </Stack>
  );
}

const FONTS = {
  'BdoGrotesk-Medium': require('../assets/fonts/BdoGrotesk-Medium.ttf'),
  'BdoGrotesk-Semibold': require('../assets/fonts/BdoGrotesk-Semibold.ttf'),
  'InstrumentSerif-Regular': require('../assets/fonts/InstrumentSerif-Regular.ttf'),
  'FragmentMono-Regular': require('../assets/fonts/FragmentMono-Regular.ttf')
};

export default function RootLayout() {
  const [loaded] = useFonts(FONTS);
  if (!loaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.backdrop }}>
      <AppStateProvider>
        <BillingProvider>
          <StatusBar style="light" />
          <Routes />
        </BillingProvider>
      </AppStateProvider>
    </GestureHandlerRootView>
  );
}
