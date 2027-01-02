import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WebViewMessageEvent, WebViewProps } from 'react-native-webview';
import { ASK_LEAVE_SCRIPT, Navigation, StatusBar, Haptic, appFlagScript, fromChatScript, navigationOf, openChatScript } from '../../packages/app-bridge/src/bridge';
import { useApp } from '../src/app-state';
import { LimitScreen } from '../src/cloud/LimitScreen';
import { takeTap } from '../src/cloud/tap';
import { useOpenCloud } from '../src/cloud/use-open';
import { handleWeb, type Ports } from '../src/editor/handle';
import { Page, leaving } from '../src/editor/leave';
import { PAGE_FAILED_LINE, Phase, READY_PATIENCE_MS, STUCK_LIMIT_MS, failureLine } from '../src/editor/lines';
import { OpeningScreen } from '../src/editor/OpeningScreen';
import { QuietCover } from '../src/editor/QuietCover';
import { openingOf } from '../src/editor/opening';
import { Move, STUCK_LINE, afterEnded, afterPatience, afterReady, checkMachine, leftForLogin, withBack } from '../src/editor/recover';
import { SessionFailure, allowedOrigins, openCloudSession, openEditorSession } from '../src/editor/session';
import { backDriven, driveScript } from '../src/editor/drive';
import { moveScript, placeBack } from '../src/editor/place';
import { Leave, dismiss, keptFor, layerRef, present } from '../src/editor/layer';
import { localEditorOf } from '../src/editor/source';
import { Feel, feel } from '../src/haptics';
import { color, radius, space, type } from '../src/theme';
import { useLayout } from '../src/ui/Centered';
import { LinePanel } from '../src/ui/tablet/LinePanel';
import { WideOpening } from '../src/ui/tablet/WideOpening';
import { chatIdOf } from '../src/editor/wide';
import { Nav } from '../src/layout';
import { Button, ButtonLook } from '../src/ui/Button';
import { HeaderAction } from '../src/ui/kit/Header';
import { MessageSquare } from 'lucide-react-native';

type Source = { url: string; origins: string[]; site: string };

const LOCAL = localEditorOf(process.env.EXPO_PUBLIC_EDITOR_DEV_URL, __DEV__);
const APP_FLAG_SCRIPT = appFlagScript();
const HAPTIC_FEEL: Record<Haptic, Feel> = { [Haptic.Select]: Feel.Select, [Haptic.Save]: Feel.Success };
const BAR_STYLE: Record<StatusBar, 'light' | 'dark'> = { [StatusBar.Light]: 'light', [StatusBar.Dark]: 'dark' };

const BACK_DRIVE_MS = 4000;
const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function EditorRoute() {
  const { host = '', sid = '', project = '', open = '' } = useLocalSearchParams<{ host?: string; sid?: string; project?: string; open?: string }>();
  const wide = useLayout().nav === Nav.Sidebar;

  return wide && host && !sid && !project ? <LinePanel host={host} chat={open} /> : <Editor />;
}

function Editor() {
  const { host = '', sid: firstSid = '', name = '', project = '', chat = '', drive, where = '', route = '', open: openChat = '', from = '' } = useLocalSearchParams<{ from?: string; open?: string; host?: string; sid?: string; name?: string; project?: string; chat?: string; drive?: string; where?: string; route?: string }>();
  const { api, session } = useApp();
  const cloud = useOpenCloud();
  const wide = useLayout().nav === Nav.Sidebar;
  const reopened = useRef(false);
  const reopenedAt = useRef<number | null>(null);
  const comeBack = useRef('');
  const started = useRef(false);
  const appChosen = useRef<string | undefined>(undefined);
  const reached = useRef(0);
  const mountedAt = useRef(Date.now());
  const web = layerRef;
  const place = { computer: host || 'local', project: project || where || chat || firstSid };
  const owner = session?.user?.id ?? '';
  const reuse = useRef(keptFor(place, owner));
  const stopPrevent = useRef<() => void>(() => undefined);
  const [sid, setSid] = useState(firstSid);
  const [attempt, setAttempt] = useState(0);
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState(reuse.current ? Phase.Ready : Phase.Opening);
  const [failure, setFailure] = useState('');
  const [source, setSource] = useState<Source | null>(reuse.current ? { url: reuse.current.uri, origins: reuse.current.origins, site: reuse.current.site } : null);
  const [round, setRound] = useState(reuse.current?.epoch ?? 0);

  const openProject = useRef(cloud.open);
  openProject.current = cloud.open;
  const stopOpening = useRef(cloud.cancel);
  stopOpening.current = cloud.cancel;

  useEffect(() => () => stopOpening.current(), []);

  const openAgain = useCallback((): void => {
    setSource(null);
    setPhase(Phase.Opening);
    void openProject.current(
      { id: project, name },
      (fresh) => {
        setSid(fresh);
        setAttempt((was) => was + 1);
      },
      appChosen.current
    );
  }, [project, name]);

  const open = useCallback(async (): Promise<void> => {
    if (reuse.current) {
      reuse.current = null;

      return;
    }

    setPhase(Phase.Opening);
    if (LOCAL) {
      setSource({ url: withBack(LOCAL.url, placeBack(route)), origins: [LOCAL.editorOrigin], site: '' });
      setPhase(Phase.Loading);
      setRound((was) => was + 1);

      return;
    }

    if (!sid && project) {
      if (!started.current) {
        started.current = true;
        const tap = takeTap(project);
        appChosen.current = tap?.app;
        tap ? openAgain() : leave();
      }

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

    setSource({ url: withBack(session.url, comeBack.current || placeBack(route)), origins: allowedOrigins(current.base, session.editorOrigin), site: new URL(current.base).origin });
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

  const exit = (): void => {
    cloud.cancel();
    stopPrevent.current();
    leave();
  };

  const asking = useMemo(
    () =>
      leaving({
        ask: () => web.current?.injectJavaScript(ASK_LEAVE_SCRIPT),
        leave: () => {
          stopPrevent.current();
          leave();
        },
        after: (ms, run) => {
          const timer = setTimeout(run, ms);

          return () => clearTimeout(timer);
        }
      }),
    []
  );

  stopPrevent.current = usePreventRemove(phase === Phase.Ready, () => asking.press(Page.Ready));

  const reopenNow = useRef<() => void>(() => undefined);

  const ports: Ports = useMemo(
    () => ({
      ready: () => {
        reopened.current = false;
        reached.current = 0;
        setPhase(Phase.Ready);
        __DEV__ && console.log('[editor-open] ready ms since open', Date.now() - mountedAt.current, 'reused', false);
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

    if (phase === Phase.Ready && leftForLogin(request.url, source?.site ?? '')) {
      recover();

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

  const recover = (): void => {
    const next = afterReady(reopenedAt.current, Date.now());
    if (next.move === Move.Fail) {
      fail(next.line);

      return;
    }

    reopenedAt.current = Date.now();
    reopen();
  };

  reopenNow.current = recover;

  const reopening = cloud.shown;
  const failed = reopening?.failure || (!reopening && phase === Phase.Failed);
  const step = reopening ? reopening.opening : openingOf(phase === Phase.Ready || phase === Phase.Failed ? Phase.Opening : phase);
  reached.current = Math.max(reached.current, step.progress);
  const showing = phase !== Phase.Ready || reopening !== null;

  const webProps: WebViewProps = {
    injectedJavaScriptBeforeContentLoaded: APP_FLAG_SCRIPT,
    injectedJavaScript: driveScript(drive, __DEV__),
    originWhitelist: ['https://*', 'http://*', 'about:*'],
    onShouldStartLoadWithRequest: allow,
    onMessage,
    onError: failPage,
    onHttpError: failPage,
    onContentProcessDidTerminate: recover,
    bounces: false,
    overScrollMode: 'never',
    automaticallyAdjustContentInsets: false,
    contentInsetAdjustmentBehavior: 'never',
    allowsBackForwardNavigationGestures: false,
    allowsLinkPreview: false,
    allowsInlineMediaPlayback: true,
    mediaPlaybackRequiresUserAction: false,
    dataDetectorTypes: 'none',
    hideKeyboardAccessoryView: true,
    sharedCookiesEnabled: true,
    setSupportMultipleWindows: false,
    webviewDebuggingEnabled: __DEV__
  };

  const overlay = chat ? (
    <View style={[styles.back, { top: insets.top + space.s2 }]}>
      <HeaderAction label="Back to the chat" onPress={leave}>
        <MessageSquare size={22} color={color.text} />
      </HeaderAction>
    </View>
  ) : null;

  useEffect(() => {
    const script = reuse.current ? moveScript(reuse.current.route, route || undefined) : undefined;
    script && web.current?.injectJavaScript(script);
  }, []);

  useEffect(() => {
    openChat && phase === Phase.Ready && web.current?.injectJavaScript(openChatScript(openChat));
  }, [phase, openChat]);

  useEffect(() => {
    from && phase === Phase.Ready && web.current?.injectJavaScript(fromChatScript(from));
  }, [phase, from]);

  const reusedAtMount = useRef(reuse.current !== null);
  useEffect(() => void (__DEV__ && reusedAtMount.current && console.log('[editor-open] ready ms since open', Date.now() - mountedAt.current, 'reused', true)), []);

  useEffect(() => {
    if (phase !== Phase.Ready || !backDriven(drive, __DEV__)) {
      return;
    }

    const timer = setTimeout(leave, BACK_DRIVE_MS);

    return () => clearTimeout(timer);
  }, [phase, drive]);

  const phaseNow = useRef(phase);
  phaseNow.current = phase;

  useEffect(() => {
    if (source) {
      present({ place, owner, route: route || undefined, epoch: round, onEdgeBack: leave, uri: source.url, origins: source.origins, site: source.site, props: webProps, overlay }, !showing);
    }
  });

  useEffect(() => () => dismiss(phaseNow.current === Phase.Ready ? Leave.Keep : Leave.Free), []);

  return (
    <View style={styles.root}>
      {showing ? (
        <View style={styles.cover} accessibilityLabel="editor status">
          {reopening?.limit ? (
            <View style={[styles.limit, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
              <LimitScreen payload={reopening.limit} onLeave={exit} onStop={cloud.freeUp} />
            </View>
          ) : failed ? (
            <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
              <Text style={styles.line}>{reopening?.failure ?? failure}</Text>
              <Button label="Try again" onPress={reopen} />
              <Button label="Back to projects" look={ButtonLook.Secondary} onPress={exit} />
            </View>
          ) : from ? (
            <QuietCover project={where} onLeave={exit} />
          ) : wide ? (
            <WideOpening name={name || where} chat={host && openChat ? chatIdOf(host, openChat) : ''} opening={{ ...step, progress: reached.current }} onLeave={exit} />
          ) : (
            <OpeningScreen name={name} opening={{ ...step, progress: reached.current }} onLeave={exit} />
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.panel },
  web: { flex: 1, backgroundColor: color.panel },
  back: { position: 'absolute', right: space.s3, backgroundColor: color.card, borderRadius: radius.full },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: color.panel },
  limit: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: space.s4, paddingHorizontal: space.gutter },
  line: { ...type.body, textAlign: 'center' }
});
