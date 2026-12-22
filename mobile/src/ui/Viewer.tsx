import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Modal, PanResponder, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nextIndex, pictureAt, shouldClose, type Artifact } from '../state/artifacts';
import { pictureHtml } from '../state/safe-html';
import { FileShape } from '../transport/types';
import { color, font, radius, space } from '../theme';
import { SafeFrame } from './SafeFrame';
import { Load, useFile } from './use-file';

const MAX_ZOOM = 5;
const SWIPE_START = 12;
const SWIPE_DOMINANCE = 1.5;
const UNZOOMED = 1.01;
const NAME_MAX_LINES = 1;

const nameOf = (path: string): string => path.split('/').at(-1) ?? path;

type PageProps = { chat: string; path: string; width: number; height: number; zoom: React.MutableRefObject<number> };

function Page({ chat, path, width, height, zoom }: PageProps) {
  const { loaded, retry } = useFile(chat, path);

  if (loaded.load === Load.Loading) {
    return (
      <View style={[styles.page, { width, height }]} accessibilityLabel="Loading picture">
        <ActivityIndicator color={color.text3} />
      </View>
    );
  }

  if (loaded.load === Load.Failed) {
    return (
      <View style={[styles.page, { width, height }]}>
        <Text style={styles.reason}>{loaded.reason}</Text>
        <Pressable style={styles.retry} onPress={retry} accessibilityRole="button" accessibilityLabel="Try again">
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const { view } = loaded;
  if (view.shape === FileShape.Svg) {
    return (
      <View style={[styles.page, { width, height }]} accessibilityLabel={`Picture ${nameOf(path)}`}>
        <SafeFrame html={pictureHtml('image/svg+xml', view.data, false)} label={nameOf(path)} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ width, height }}
      contentContainerStyle={[styles.zoom, { width, height }]}
      maximumZoomScale={MAX_ZOOM}
      minimumZoomScale={1}
      centerContent
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={32}
      onScroll={(event: NativeSyntheticEvent<NativeScrollEvent & { zoomScale?: number }>) => (zoom.current = event.nativeEvent.zoomScale ?? 1)}
    >
      <Image source={{ uri: `data:${view.mime};base64,${view.data}` }} style={{ width, height }} resizeMode="contain" accessibilityLabel={`Picture ${nameOf(path)}`} />
    </ScrollView>
  );
}

type Props = { chat: string; pictures: Artifact[]; start: number; onClose: () => void };

export function Viewer({ chat, pictures, start, onClose }: Props) {
  const { width, height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const [at, setAt] = useState(start);
  const pager = useRef<ScrollViewInstance>(null);
  const zoom = useRef(1);
  const drag = useRef(new Animated.Value(0)).current;

  const goTo = (index: number) => {
    setAt(index);
    pager.current?.scrollTo({ x: index * width, animated: true });
  };

  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, move) => zoom.current <= UNZOOMED && move.dy > SWIPE_START && move.dy > Math.abs(move.dx) * SWIPE_DOMINANCE,
        onPanResponderMove: (_, move) => drag.setValue(Math.max(0, move.dy)),
        onPanResponderRelease: (_, move) => (shouldClose(move.dy, move.vy) ? onClose() : Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start()),
        onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start()
      }),
    [drag, onClose]
  );

  const settled = (event: NativeSyntheticEvent<NativeScrollEvent>) => setAt(pictureAt(event.nativeEvent.contentOffset.x, width, pictures.length));
  const current = pictures[at];
  const faded = drag.interpolate({ inputRange: [0, height / 2], outputRange: [1, 0.3], extrapolate: 'clamp' });

  return (
    <Modal animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait']}>
      <Animated.View style={[styles.root, { opacity: faded, transform: [{ translateY: drag }] }]} {...swipe.panHandlers} accessibilityViewIsModal>
        <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: start * width, y: 0 }} onMomentumScrollEnd={settled} scrollEventThrottle={32}>
          {pictures.map((one, index) => (
            <Page key={one.path} chat={chat} path={one.path} width={width} height={height} zoom={index === at ? zoom : { current: 1 }} />
          ))}
        </ScrollView>

        <View style={[styles.top, { paddingTop: top + space.s2 }]} pointerEvents="box-none">
          <Pressable style={styles.round} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close viewer">
            <X size={20} color={color.text} />
          </Pressable>
          <View style={styles.caption} pointerEvents="none">
            <Text style={styles.name} numberOfLines={NAME_MAX_LINES}>{nameOf(current.path)}</Text>
            <Text style={styles.count} accessibilityLabel={`Picture ${at + 1} of ${pictures.length}`}>{`${at + 1} / ${pictures.length}`}</Text>
          </View>
        </View>

        {pictures.length > 1 && (
          <View style={[styles.arrows, { paddingBottom: bottom + space.s4 }]} pointerEvents="box-none">
            <Pressable style={[styles.round, at === 0 && styles.off]} onPress={() => goTo(nextIndex(at, pictures.length, -1))} disabled={at === 0} accessibilityRole="button" accessibilityLabel="Previous picture">
              <ChevronLeft size={22} color={color.text} />
            </Pressable>
            <Pressable style={[styles.round, at === pictures.length - 1 && styles.off]} onPress={() => goTo(nextIndex(at, pictures.length, 1))} disabled={at === pictures.length - 1} accessibilityRole="button" accessibilityLabel="Next picture">
              <ChevronRight size={22} color={color.text} />
            </Pressable>
          </View>
        )}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  page: { alignItems: 'center', justifyContent: 'center', padding: space.s6, gap: space.s3 },
  zoom: { alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingHorizontal: space.s4 },
  caption: { flex: 1 },
  name: { color: color.text, fontSize: font.sub, fontWeight: '600' },
  count: { color: color.text2, fontSize: font.sm },
  round: { width: 44, height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(40,40,40,0.85)' },
  off: { opacity: 0.35 },
  arrows: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.s4 },
  reason: { color: color.text, fontSize: font.body, textAlign: 'center', lineHeight: 22 },
  retry: { minHeight: 44, paddingHorizontal: space.s5, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, backgroundColor: color.tile },
  retryText: { color: color.text, fontSize: font.body, fontWeight: '600' }
});
