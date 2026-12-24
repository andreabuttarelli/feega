import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { ASK_LEAVE_SCRIPT, Navigation, StatusBar, Haptic, appFlagScript, navigationOf } from '../../packages/app-bridge/src/bridge';
import { useApp } from '../src/app-state';
import { useOpenCloud } from '../src/cloud/use-open';
import { handleWeb, type Ports } from '../src/editor/handle';
import { Page, leaving } from '../src/editor/leave';
import { PAGE_FAILED_LINE, Phase, READY_PATIENCE_MS, STUCK_LIMIT_MS, failureLine } from '../src/editor/lines';
import { OpeningScreen } from '../src/editor/OpeningScreen';
import { openingOf } from '../src/editor/opening';
import { Move, STUCK_LINE, afterEnded, afterPatience, checkMachine, leftForLogin, withBack } from '../src/editor/recover';
import { SessionFailure, allowedOrigins, openCloudSession, openEditorSession } from '../src/editor/session';
import { localEditorOf } from '../src/editor/source';
import { Feel, feel } from '../src/haptics';
import { color, space, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';

type Source = { url: string; origins: string[] };

const LOCAL = localEditorOf(process.env.EXPO_PUBLIC_EDITOR_DEV_URL, __DEV__);
const APP_FLAG_SCRIPT = appFlagScript();
const HAPTIC_FEEL: Record<Haptic, Feel> = { [Haptic.Select]: Feel.Select, [Haptic.Save]: Feel.Success };
const BAR_STYLE: Record<StatusBar, 'light' | 'dark'> = { [StatusBar.Light]: 'light', [StatusBar.Dark]: 'dark' };

const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function Editor() {
  const { host = '', sid: firstSid = '', name = '', project = '' } = useLocalSearchParams<{ host?: string; sid?: string; name?: string; project?: string }>();
  const { api } = useApp();
  const cloud = useOpenCloud();
  const reopened = useRef(false);
  const comeBack = useRef('');
  const leaveAllowed = useRef(false);
  const web = useRef<WebView>(null);
  const navigation = useNavigation();
  const [sid, setSid] = useState(firstSid);
  const [attempt, setAttempt] = useState(0);
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState(Phase.Opening);
  const [failure, setFailure] = useState('');
  const [source, setSource] = useState<Source | null>(null);
  const [round, setRound] = useState(0);

  const openProject = useRef(cloud.open);
  openProject.current = cloud.open;

  const openAgain = useCallback((): void => {
    setSource(null);
    setPhase(Phase.Opening);
    void openProject.current({ id: project, name }, (fresh) => {
      setSid(fresh);
      setAttempt((was) => was + 1);
    });
  }, [project, name]);

  const open = useCallback(async (): Promise<void> => {
    setPhase(Phase.Opening);
    if (LOCAL) {
      setSource({ url: LOCAL.url, origins: [LOCAL.editorOrigin] });
      setPhase(Phase.Loading);
      setRound((was) => was + 1);

      return;
    }

    const current = api();
    const session = current ? await (sid ? openCloudSession(current, sid) : openEditorSession(current, host)) : null;
    if (!current || !session) {
      router.replace('/login');

      return;
    }

    if (!session.ok && session.failure === SessionFailure.Ended && project) {
      const next = afterEnded(!reopened.current);
      if (next.move === Move.Reopen) {
        reopened.current = true;
        openAgain();

        return;
      }
    }

    if (!session.ok) {
      setFailure(failureLine(session.failure));
      setPhase(Phase.Failed);

      return;
    }

    setSource({ url: withBack(session.url, comeBack.current), origins: allowedOrigins(current.base, session.editorOrigin) });
    comeBack.current = '';
    setPhase(Phase.Loading);
    setRound((was) => was + 1);
  }, [api, host, sid, attempt, project, openAgain]);

  useEffect(() => {
    void open();

    return () => setStatusBarStyle('light');
  }, [open]);

  const fail = useCallback((line: string): void => {
    setFailure(line);
    setPhase(Phase.Failed);
  }, []);

  useEffect(() => {
    if (phase !== Phase.Loading) {
      return;
    }

    let waiting = true;
    const timer = setTimeout(async () => {
      const current = api();
      const check = project && current ? await checkMachine(current, project, sid) : null;
      if (!waiting) {
        return;
      }

      const next = check ? afterPatience(check, !reopened.current) : { move: Move.Wait, line: '' };
      if (next.move === Move.Reopen) {
        reopened.current = true;
        openAgain();

        return;
      }

      if (next.move === Move.Fail) {
        fail(next.line);

        return;
      }

      setPhase((now) => (now === Phase.Loading ? Phase.Stuck : now));
    }, READY_PATIENCE_MS);

    return () => {
      waiting = false;
      clearTimeout(timer);
    };
  }, [phase, round, api, project, sid, openAgain, fail]);

  useEffect(() => {
    if (phase !== Phase.Stuck) {
      return;
    }

    const timer = setTimeout(() => fail(STUCK_LINE), STUCK_LIMIT_MS);

    return () => clearTimeout(timer);
  }, [phase, fail]);

  const phaseNow = useRef(phase);
  phaseNow.current = phase;

  const exit = (): void => {
    cloud.cancel();
    leaveAllowed.current = true;
    leave();
  };

  const asking = useMemo(
    () =>
      leaving({
        ask: () => web.current?.injectJavaScript(ASK_LEAVE_SCRIPT),
        leave: () => {
          leaveAllowed.current = true;
          leave();
        },
        after: (ms, run) => {
          const timer = setTimeout(run, ms);

          return () => clearTimeout(timer);
        }
      }),
    []
  );

  useEffect(
    () =>
      navigation.addListener('beforeRemove', (event) => {
        if (leaveAllowed.current || phaseNow.current !== Phase.Ready) {
          return;
        }

        event.preventDefault();
        asking.press(Page.Ready);
      }),
    [navigation, asking]
  );

  const reopenNow = useRef<() => void>(() => undefined);


  const ports: Ports = useMemo(
    () => ({
      ready: () => {
        reopened.current = false;
        setPhase(Phase.Ready);
      },
      back: asking.left,
      haptic: (style) => feel(HAPTIC_FEEL[style]),
      share: (url) => void Share.share({ url }),
      outside: (url) => void Linking.openURL(url),
      statusBar: (style) => setStatusBarStyle(BAR_STYLE[style]),
      purchase: () => router.push('/paywall'),
      sessionEnded: (back) => {
        comeBack.current = back;
        reopenNow.current();
      },
      leaveAsked: asking.asked
    }),
    [asking]
  );

  const origins = source?.origins ?? [];

  const onMessage = (event: WebViewMessageEvent) => handleWeb({ raw: event.nativeEvent.data, from: event.nativeEvent.url, allowed: origins }, ports);

  const allow = (request: { url: string; isTopFrame?: boolean }) => {
    if (request.isTopFrame === false) {
      return true;
    }

    if (phase === Phase.Ready && leftForLogin(request.url, origins)) {
      reopen();

      return false;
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
    reopened.current = false;
    if (project) {
      openAgain();

      return;
    }

    void open();
  };

  reopenNow.current = reopen;

  const reopening = cloud.shown;
  const showing = phase !== Phase.Ready || reopening !== null;

  return (
    <View style={styles.root}>
      {source ? (
        <WebView
          key={round}
          ref={web}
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
        <View style={styles.cover} accessibilityLabel="editor status">
          {reopening?.failure || (!reopening && phase === Phase.Failed) ? (
            <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
              <Text style={styles.line}>{reopening?.failure ?? failure}</Text>
              <Button label="Try again" onPress={reopen} />
              <Button label="Back to projects" look={ButtonLook.Secondary} onPress={exit} />
            </View>
          ) : (
            <OpeningScreen name={name} opening={reopening ? reopening.opening : openingOf(phase as Exclude<Phase, Phase.Ready | Phase.Failed>)} onLeave={exit} />
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.panel },
  web: { flex: 1, backgroundColor: color.panel },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: color.panel },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: space.s4, paddingHorizontal: space.gutter },
  line: { ...type.body, textAlign: 'center' }
});
