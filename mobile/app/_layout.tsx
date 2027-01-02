import '../src/random';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Gate, gateOf, landingOf } from '../src/gate';
import { EditorLayer } from '../src/editor/EditorLayer';
import { AppStateProvider, Phase, useApp } from '../src/app-state';
import { BillingProvider } from '../src/purchases/billing';
import { UpdateProvider } from '../src/update/use-update';
import { DeckProvider } from '../src/ui/DeckProvider';
import { PushGate, usePushSession } from '../src/ui/use-push';
import { color } from '../src/theme';

function Routes() {
  const { phase, onboarded, session, recovering, connected, linked } = useApp();
  const gate = gateOf({ onboarded, signedIn: session !== null, paired: connected, machines: linked.length, recovering });
  usePushSession(phase === Phase.Ready && gate === Gate.App ? PushGate.Ready : PushGate.Waiting);

  if (phase === Phase.Loading) {
    return null;
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.panel } }}>
      <Stack.Screen name="auth/callback" />
      <Stack.Protected guard={gate === Gate.Onboarding}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={gate === Gate.NewPassword}>
        <Stack.Screen name="new-password" />
      </Stack.Protected>
      <Stack.Protected guard={session === null} redirectTo={landingOf(gate)}>
        <Stack.Screen name="login" />
        <Stack.Screen name="email" />
      </Stack.Protected>
      <Stack.Screen name="connect" />
      <Stack.Screen name="pair" />
      <Stack.Screen name="paywall" />
      <Stack.Protected guard={gate === Gate.App}>
        <Stack.Screen name="settings" />
        <Stack.Screen name="delete-account" />
      </Stack.Protected>
      <Stack.Protected guard={gate === Gate.App} redirectTo={landingOf(gate)}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="inbox/[id]" />
        <Stack.Screen name="swipes" />
        <Stack.Screen name="thread/[id]" options={{ animation: 'none' }} />
        <Stack.Screen name="run/[id]" />
        <Stack.Screen name="page" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="editor" options={{ gestureEnabled: true, fullScreenGestureEnabled: false, animation: 'slide_from_right', contentStyle: { backgroundColor: color.panel } }} />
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
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.panel }}>
      <AppStateProvider>
        <DeckProvider>
          <UpdateProvider>
            <BillingProvider>
              <StatusBar style="light" />
              <Routes />
              <EditorLayer />
            </BillingProvider>
          </UpdateProvider>
        </DeckProvider>
      </AppStateProvider>
    </GestureHandlerRootView>
  );
}
