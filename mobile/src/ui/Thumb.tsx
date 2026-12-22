import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { openPage } from '../state/open-page';
import { color, font, radius, space } from '../theme';
import { PageFrame } from './PageFrame';

const DESKTOP_WIDTH = 1280;
const DESKTOP_HEIGHT = 800;

type Props = { url: string; title: string; label?: string };

export function Thumb({ url, title, label }: Props) {
  const [width, setWidth] = useState(0);
  const scale = width / DESKTOP_WIDTH;
  const open = () => openPage({ url, title });
  const measure = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  return (
    <Pressable onPress={open} style={styles.wrap} accessibilityLabel={`Open ${title} full screen`}>
      <View style={[styles.frame, { aspectRatio: DESKTOP_WIDTH / DESKTOP_HEIGHT }]} onLayout={measure}>
        {width > 0 ? (
          <View pointerEvents="none" style={{ width: DESKTOP_WIDTH, height: DESKTOP_HEIGHT, transform: [{ scale }], transformOrigin: 'top left' }}>
            <PageFrame url={url} />
          </View>
        ) : null}
      </View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  frame: { width: '100%', overflow: 'hidden', borderRadius: radius.sm, borderWidth: 1, borderColor: color.fieldBorder, backgroundColor: color.thumb },
  label: { color: color.text2, fontSize: font.small, marginTop: space.s1 }
});
