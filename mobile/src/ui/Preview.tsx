import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { openPage } from '../state/open-page';
import { color, font, radius } from '../theme';
import { PageFrame } from './PageFrame';

const DESKTOP_WIDTH = 1280;
const DESKTOP_HEIGHT = 800;
const SCAN_MARGIN = 8;

type Props = { beforeUrl: string; afterUrl: string; title: string };

export function Preview({ beforeUrl, afterUrl, title }: Props) {
  const [width, setWidth] = useState(0);
  const [holdBefore, setHoldBefore] = useState(false);
  const scale = width / DESKTOP_WIDTH;
  const measure = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const shown = holdBefore ? beforeUrl : afterUrl;

  return (
    <Pressable onPress={() => openPage({ url: afterUrl, title })} accessibilityLabel={`Open ${title} full screen`}>
      <View style={styles.preview} onLayout={measure}>
        {width > 0 ? (
          <View pointerEvents="none" style={{ width: DESKTOP_WIDTH, height: DESKTOP_HEIGHT, transform: [{ scale }], transformOrigin: 'top left' }}>
            <PageFrame url={shown} />
          </View>
        ) : null}
        <View style={styles.tag}>
          <Text style={styles.tagText}>{holdBefore ? 'Before' : 'After'}</Text>
        </View>
        <Pressable style={styles.hold} onPressIn={() => setHoldBefore(true)} onPressOut={() => setHoldBefore(false)} accessibilityLabel="Hold to see before">
          <Text style={styles.tagText}>Hold for before</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  preview: { overflow: 'hidden', aspectRatio: 16 / 10, backgroundColor: color.input },
  tag: { position: 'absolute', top: SCAN_MARGIN, left: SCAN_MARGIN, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.sm, backgroundColor: color.scrim },
  hold: { position: 'absolute', right: SCAN_MARGIN, bottom: SCAN_MARGIN, height: 22, paddingHorizontal: 10, justifyContent: 'center', borderRadius: radius.sm, backgroundColor: color.scrim },
  tagText: { color: color.accentInk, fontSize: font.xs, fontWeight: '500' }
});
