import { router, useLocalSearchParams } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { Navigation, StatusBar, Haptic, appFlagScript, navigationOf } from '../../packages/app-bridge/src/bridge';
import { useApp } from '../src/app-state';
import { handleWeb, type Ports } from '../src/editor/handle';
import { PAGE_FAILED_LINE, Phase, READY_PATIENCE_MS, failureLine } from '../src/editor/lines';
import { OpeningScreen } from '../src/editor/OpeningScreen';
import { openingOf } from '../src/editor/opening';
import { SessionFailure, allowedOrigins, openEditorSession } from '../src/editor/session';
import { localEditorOf } from '../src/editor/source';
import { Feel, feel } from '../src/haptics';
import { color, space, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';

type Source = { url: string; origins: string[] };

const LOCAL = localEditorOf(process.env.EXPO_PUBLIC_EDITOR_DEV_URL, __DEV__);
const LOGIN_PATH = '/login';
const APP_FLAG_SCRIPT = appFlagScript();
const HAPTIC_FEEL: Record<Haptic, Feel> = { [Haptic.Select]: Feel.Select, [Haptic.Save]: Feel.Success };
const BAR_STYLE: Record<StatusBar, 'light' | 'dark'> = { [StatusBar.Light]: 'light', [StatusBar.Dark]: 'dark' };

const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function Editor() {
  const { host, name = '' } = useLocalSearchParams<{ host: string; name?: string }>();
  const { api } = useApp();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState(Phase.Opening);
  const [failure, setFailure] = useState('');
  const [source, setSource] = useState<Source | null>(null);
  const [round, setRound] = useState(0);

  const open = useCallback(async (): Promise<void> => {
    setPhase(Phase.Opening);
    if (LOCAL) {
      setSource({ url: LOCAL.url, origins: [LOCAL.editorOrigin] });
      setPhase(Phase.Loading);
      setRound((was) => was + 1);

      return;
    }

    const current = api();
    const session = current ? await openEditorSession(current, host) : null;
    if (!current || !session) {
      router.replace('/login');

      return;
    }

    if (!session.ok && session.failure === SessionFailure.Server) {
      setSource({ url: `${current.base}${LOGIN_PATH}`, origins: allowedOrigins(current.base, current.base) });
      setPhase(Phase.Loading);
      setRound((was) => was + 1);

      return;
    }

    if (!session.ok) {
      setFailure(failureLine(session.failure));
      setPhase(Phase.Failed);

      return;
    }

    setSource({ url: session.url, origins: allowedOrigins(current.base, session.editorOrigin) });
    setPhase(Phase.Loading);
    setRound((was) => was + 1);
  }, [api, host]);

  useEffect(() => {
    void open();

    return () => setStatusBarStyle('light');
  }, [open]);

  useEffect(() => {
    if (phase !== Phase.Loading) {
      return;
    }

    const timer = setTimeout(() => setPhase((now) => (now === Phase.Loading ? Phase.Stuck : now)), READY_PATIENCE_MS);

    return () => clearTimeout(timer);
  }, [phase, round]);

  const ports: Ports = useMemo(
    () => ({
      ready: () => setPhase(Phase.Ready),
      back: leave,
      haptic: (style) => feel(HAPTIC_FEEL[style]),
      share: (url) => void Share.share({ url }),
      outside: (url) => void Linking.openURL(url),
      statusBar: (style) => setStatusBarStyle(BAR_STYLE[style]),
      purchase: () => router.push('/paywall')
    }),
    []
  );

  const origins = source?.origins ?? [];

  const onMessage = (event: WebViewMessageEvent) => handleWeb({ raw: event.nativeEvent.data, from: event.nativeEvent.url, allowed: origins }, ports);

  const allow = (request: { url: string; isTopFrame?: boolean }) => {
    if (request.isTopFrame === false) {
      return true;
    }

    const where = navigationOf(request.url, origins);
    if (where === Navigation.Outside) {
      void Linking.openURL(request.url);
    }

    return where === Navigation.Inside;
  };

  const failPage = () => {
    setFailure(PAGE_FAILED_LINE);
    setPhase(Phase.Failed);
  };

  const reopen = (): void => {
    void open();
  };

  const showing = phase !== Phase.Ready;

  return (
    <View style={styles.root}>
      {source ? (
        <WebView
          key={round}
          source={{ uri: source.url }}
          style={styles.web}
          injectedJavaScriptBeforeContentLoaded={APP_FLAG_SCRIPT}
          originWhitelist={['https://*', 'http://*', 'about:*']}
          onShouldStartLoadWithRequest={allow}
          onMessage={onMessage}
          onError={failPage}
          onHttpError={failPage}
          onContentProcessDidTerminate={reopen}
          bounces={false}
          overScrollMode="never"
          automaticallyAdjustContentInsets={false}
          contentInsetAdjustmentBehavior="never"
          allowsBackForwardNavigationGestures={false}
          allowsLinkPreview={false}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          dataDetectorTypes="none"
          hideKeyboardAccessoryView
          sharedCookiesEnabled
          setSupportMultipleWindows={false}
          webviewDebuggingEnabled={__DEV__}
        />
      ) : null}
      {showing ? (
        <View style={[styles.cover, { paddingTop: insets.top, paddingBottom: insets.bottom }]} accessibilityLabel="editor status">
          {phase === Phase.Failed ? (
            <View style={styles.center}>
              <Text style={styles.line}>{failure}</Text>
              <Button label="Try again" onPress={reopen} />
              <Button label="Back to projects" look={ButtonLook.Secondary} onPress={leave} />
            </View>
          ) : (
            <View style={styles.center}>
              <OpeningScreen name={name} opening={openingOf(phase)} />
              {phase === Phase.Stuck ? <Button label="Back to projects" look={ButtonLook.Secondary} onPress={leave} /> : null}
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.panel },
  web: { flex: 1, backgroundColor: color.panel },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: color.panel, justifyContent: 'center' },
  center: { alignItems: 'center', gap: space.s4, paddingHorizontal: space.gutter },
  line: { ...type.body, textAlign: 'center' }
});
