import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { ShellLayout } from '../layout';
import { openPage } from '../state/open-page';
import { color, face, font, radius, space } from '../theme';
import { useLayout } from './Centered';
import { PageFrame } from './PageFrame';
import { useViewTabs } from './ViewTabsProvider';

const DESKTOP_WIDTH = 1280;
const DESKTOP_HEIGHT = 800;

type Props = { url: string; title: string; route?: string; label?: string };

export function Thumb({ url, title, route, label }: Props) {
  const { mode } = useLayout();
  const { openPageTab } = useViewTabs();
  const [width, setWidth] = useState(0);
  const scale = width / DESKTOP_WIDTH;
  const open = () => {
    if (mode === ShellLayout.Desktop) {
      openPageTab({ url, title, route });

      return;
    }

    openPage({ url, title });
  };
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
  frame: { width: '100%', overflow: 'hidden', borderRadius: radius.lg, backgroundColor: color.tile },
  label: { color: color.text2, fontFamily: face.body, fontSize: font.small, marginTop: space.s1 }
});
