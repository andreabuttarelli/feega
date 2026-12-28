import { useEffect, useRef } from 'react';
import { AppState, PanResponder, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useApp } from '../app-state';
import { EDGE_PX, isEdgeBack } from './edge';
import { guarded } from './guard';
import { Leave, dismiss, freeIf, layerRef, tick, useLayer } from './layer';
import { Moment, staleIn } from './keep';

const TICK_MS = 30 * 1000;

export function EditorLayer() {
  const { mounted, visible, attached, key } = useLayer();
  const { session, linked } = useApp();
  const owner = session?.user?.id ?? '';
  const computers = linked.map((one) => one.id).join('|');
  const back = useRef(() => undefined as void);
  back.current = mounted?.onEdgeBack ?? (() => undefined);

  const edge = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderRelease: (_event, gesture) => isEdgeBack({ startX: gesture.x0, dx: gesture.dx, dy: gesture.dy }) && back.current()
    })
  ).current;

  useEffect(() => {
    const warning = AppState.addEventListener('memoryWarning', () => tick(Moment.MemoryWarning));
    const timer = setInterval(() => tick(Moment.Tick), TICK_MS);

    return () => (warning.remove(), clearInterval(timer));
  }, []);

  useEffect(() => freeIf((one) => staleIn({ ...one.place, owner: one.owner }, { owner, computers: computers ? computers.split('|') : [] })), [owner, computers]);

  if (mounted === null) {
    return null;
  }

  return (
    <View style={[StyleSheet.absoluteFill, !visible && styles.hidden]} pointerEvents={visible ? 'auto' : 'none'}>
      <WebView key={key} ref={layerRef} source={{ uri: mounted.uri }} style={styles.web} {...guarded(mounted.props, attached, () => dismiss(Leave.Free))} />
      {visible ? <View style={styles.strip} {...edge.panHandlers} accessibilityLabel="Swipe right to go back" /> : null}
      {visible ? mounted.overlay : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  web: { flex: 1 },
  strip: { position: 'absolute', top: 0, bottom: 0, left: 0, width: EDGE_PX }
});
