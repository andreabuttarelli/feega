import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nextIndex, pictureAt, shouldClose, type Artifact } from '../state/artifacts';
import { pictureHtml } from '../state/safe-html';
import { FileShape } from '../transport/types';
import { color, face, font, leading, radius, space } from '../theme';
import { useApp } from '../app-state';
import { troubleOf } from './status-banner';
import { SafeFrame, Scroll } from './SafeFrame';
import { Load, useFile } from './use-file';

const MAX_ZOOM = 5;
const NAME_MAX_LINES = 1;
const OFFLINE_NOTE = 'Your computer is offline. Showing what is already loaded.';

const nameOf = (path: string): string => path.split('/').at(-1) ?? path;

type PageProps = { chat: string; path: string; width: number; height: number };

function Page({ chat, path, width, height }: PageProps) {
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
        {!loaded.private && (
          <Pressable style={styles.retry} onPress={retry} accessibilityRole="button" accessibilityLabel="Try again">
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        )}
      </View>
    );
  }

  const { view } = loaded;
  if (view.shape === FileShape.Svg) {
    return (
      <View style={{ width, height }} accessibilityLabel={`Picture ${nameOf(path)}`}>
        <SafeFrame html={pictureHtml('image/svg+xml', view.data, false)} label={nameOf(path)} scroll={Scroll.Locked} />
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
      alwaysBounceVertical={false}
      alwaysBounceHorizontal={false}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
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
  const { linked } = useApp();
  const offline = troubleOf(linked) !== undefined;

  const goTo = (index: number) => {
    setAt(index);
    pager.current?.scrollTo({ x: index * width, animated: true });
  };

  const pulled = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, velocity } = event.nativeEvent;
    shouldClose(-contentOffset.y, -(velocity?.y ?? 0)) && onClose();
  };

  const settled = (event: NativeSyntheticEvent<NativeScrollEvent>) => setAt(pictureAt(event.nativeEvent.contentOffset.x, width, pictures.length));
  const current = pictures[at];

  return (
    <Modal animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait']}>
      <View style={styles.root} accessibilityViewIsModal>
        <ScrollView ref={pager} horizontal pagingEnabled directionalLockEnabled alwaysBounceVertical showsHorizontalScrollIndicator={false} contentOffset={{ x: start * width, y: 0 }} onMomentumScrollEnd={settled} onScrollEndDrag={pulled} scrollEventThrottle={32}>
          {pictures.map((one) => (
            <Page key={one.path} chat={chat} path={one.path} width={width} height={height} />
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

        {offline && (
          <View style={[styles.offline, { paddingTop: top + 64 }]} pointerEvents="none" accessibilityRole="alert">
            <Text style={styles.offlineText}>{OFFLINE_NOTE}</Text>
          </View>
        )}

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
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.black },
  page: { alignItems: 'center', justifyContent: 'center', padding: space.s6, gap: space.s3 },
  zoom: { alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingHorizontal: space.s4 },
  caption: { flex: 1 },
  name: { color: color.text, fontSize: font.body, fontFamily: face.strong },
  count: { color: color.text2, fontFamily: face.body, fontSize: font.small },
  round: { width: 44, height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color.float },
  off: { opacity: 0.35 },
  arrows: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.s4 },
  offline: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'flex-start', paddingHorizontal: space.s4 },
  offlineText: { overflow: 'hidden', paddingHorizontal: space.s4, paddingVertical: space.s3, borderRadius: radius.lg, backgroundColor: color.float, color: color.statusInk, fontFamily: face.body, fontSize: font.label, textAlign: 'center' },
  reason: { color: color.text, fontFamily: face.body, fontSize: font.body, textAlign: 'center', lineHeight: leading.b },
  retry: { minHeight: 44, paddingHorizontal: space.gutter, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, backgroundColor: color.tile },
  retryText: { color: color.text, fontSize: font.body, fontFamily: face.strong }
});
