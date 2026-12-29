import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { color, space, type } from '../theme';
import { ItemKind } from '../transport/types';
import { PAGE_AFTER, PAGE_BEFORE } from './demo-page';
import { HIDDEN_FROM_READERS } from './hidden';
import { useMoving } from './pixel/use-moving';
import { ItemRow } from './rows/registry';
import { Thumb } from './Thumb';

const FADE_MS = 320;
const ASK = 'Say what we sell, and make the button orange.';
const DONE = 'Done. Keep it?';
const EXAMPLE = 'Example: you ask Feego for a change and see your page before and after';
const TITLE = 'studio nove';

const BEATS = [
  { asked: false, changed: false, ms: 1400 },
  { asked: true, changed: false, ms: 2200 },
  { asked: true, changed: true, ms: 4000 }
];

const STILL = BEATS.length - 1;

function Fade({ shown, style, children }: { shown: boolean; style?: object; children: ReactNode }) {
  const opacity = useRef(new Animated.Value(shown ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(opacity, { toValue: shown ? 1 : 0, duration: FADE_MS, useNativeDriver: true }).start();
  }, [shown]);

  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

export function FirstChat() {
  const moving = useMoving();
  const [beat, setBeat] = useState(0);
  const { asked, changed, ms } = BEATS[moving ? beat : STILL];

  useEffect(() => {
    if (!moving) {
      return;
    }

    const timer = setTimeout(() => setBeat((current) => (current + 1) % BEATS.length), ms);

    return () => clearTimeout(timer);
  }, [moving, beat]);

  return (
    <View accessible accessibilityLabel={EXAMPLE}>
      <View style={styles.chat} pointerEvents="none" {...HIDDEN_FROM_READERS}>
        <Fade shown={asked}>
          <ItemRow item={{ kind: ItemKind.User, text: ASK }} rowKey="ask" />
        </Fade>
        <View>
          <View style={styles.page}>
            <Thumb url={PAGE_BEFORE} title={TITLE} />
          </View>
          <Fade shown={changed} style={styles.over}>
            <View style={styles.page}>
              <Thumb url={PAGE_AFTER} title={TITLE} />
            </View>
          </Fade>
          <Text style={styles.label}>{changed ? 'After' : 'Before'}</Text>
        </View>
        <Fade shown={changed}>
          <ItemRow item={{ kind: ItemKind.Agent, text: DONE }} rowKey="done" />
        </Fade>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chat: { gap: space.s3 },
  page: { flexDirection: 'row' },
  label: { ...type.small, color: color.text2, marginTop: space.s1 },
  over: { position: 'absolute', top: 0, left: 0, right: 0 }
});
