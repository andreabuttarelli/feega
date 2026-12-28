import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { ShellLayout } from '../layout';
import { persisted } from '../persisted';
import { openPage } from '../state/open-page';
import { color, radius, space, type } from '../theme';
import { useLayout } from './Centered';
import { PageFrame } from './PageFrame';
import { useViewTabs } from './ViewTabsProvider';

const DESKTOP_WIDTH = 1280;
const DESKTOP_HEIGHT = 800;
const PHONE_WIDTH = 430;
const SCAN_MARGIN = 8;
const HOLD_MS = 150;
const HINT_KEY = 'feega.holdHint';
const HINT_TAUGHT = '1';

export enum Fit {
  Desktop = 'desktop',
  Phone = 'phone'
}

type Props = { beforeUrl: string; afterUrl: string; title: string; fit?: Fit; onOpen?: () => void };

export function Preview({ beforeUrl, afterUrl, title, fit = Fit.Desktop, onOpen }: Props) {
  const { mode } = useLayout();
  const { openPageTab } = useViewTabs();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const { width } = box;
  const phone = fit === Fit.Phone;
  const pageWidth = phone ? PHONE_WIDTH : DESKTOP_WIDTH;
  const [holdBefore, setHoldBefore] = useState(false);
  const [taught, setTaught] = useState(true);

  useEffect(() => {
    void persisted.get(HINT_KEY).then((value) => {
      setTaught(value === HINT_TAUGHT);
      void persisted.set(HINT_KEY, HINT_TAUGHT);
    });
  }, []);

  const learn = () => {
    setHoldBefore(true);
    setTaught(true);
    void persisted.set(HINT_KEY, HINT_TAUGHT);
  };
  const scale = width / pageWidth;
  const pageHeight = phone ? box.height / scale : DESKTOP_HEIGHT;
  const measure = (event: LayoutChangeEvent) => setBox(event.nativeEvent.layout);
  const shown = holdBefore ? beforeUrl : afterUrl;
  const open = () => {
    if (onOpen) {
      onOpen();

      return;
    }

    if (mode === ShellLayout.Desktop) {
      openPageTab({ url: afterUrl, title });

      return;
    }

    openPage({ url: afterUrl, title });
  };

  return (
    <Pressable style={phone && styles.fill} onPress={open} delayLongPress={HOLD_MS} onLongPress={learn} onPressOut={() => setHoldBefore(false)} accessibilityLabel={`Open ${title} full screen. Hold to see before`}>
      <View style={[styles.preview, phone && styles.fill]} onLayout={measure}>
        {width > 0 && pageHeight > 0 ? (
          <View pointerEvents="none" style={{ width: pageWidth, height: pageHeight, transform: [{ scale }], transformOrigin: 'top left' }}>
            <PageFrame url={shown} />
          </View>
        ) : null}
        <View style={styles.tag}>
          <Text style={styles.tagText}>{holdBefore ? 'Before' : taught ? 'After' : 'After · hold to see before'}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  preview: { overflow: 'hidden', aspectRatio: 16 / 10, backgroundColor: color.input },
  tag: { position: 'absolute', top: SCAN_MARGIN, left: SCAN_MARGIN, paddingHorizontal: space.s2, paddingVertical: space.s1, borderRadius: radius.sm, backgroundColor: color.scrim },
  tagText: { ...type.small, color: color.accentInk }
});
