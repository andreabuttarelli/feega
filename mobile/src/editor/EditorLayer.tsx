import { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Moment } from './keep';
import { layerRef, tick, useLayer } from './layer';

const TICK_MS = 30 * 1000;

export function EditorLayer() {
  const { mounted, visible, key } = useLayer();

  useEffect(() => {
    const warning = AppState.addEventListener('memoryWarning', () => tick(Moment.MemoryWarning));
    const timer = setInterval(() => tick(Moment.Tick), TICK_MS);

    return () => (warning.remove(), clearInterval(timer));
  }, []);

  if (mounted === null) {
    return null;
  }

  return (
    <View style={[StyleSheet.absoluteFill, !visible && styles.hidden]} pointerEvents={visible ? 'auto' : 'none'}>
      <WebView key={key} ref={layerRef} source={{ uri: mounted.uri }} style={styles.web} {...mounted.props} />
      {visible ? mounted.overlay : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  web: { flex: 1 }
});
