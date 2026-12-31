import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { radius, space } from '../theme';
import { ItemKind, type Item } from '../transport/types';
import { HIDDEN_FROM_READERS } from './hidden';
import { NoveSite, Shelf, Version } from './NoveSite';
import { useMoving } from './pixel/use-moving';
import { ItemRow } from './rows/registry';
import type { Mood } from './use-living-face';

const FADE_MS = 700;
const BUBBLE_HALF = 22;
const PAGE_TOP = BUBBLE_HALF + space.s2;
const EXAMPLE = 'Example: you ask your agent to make the new collection the hero, and your page changes';

const ASK: Item = { kind: ItemKind.User, text: 'Make the new collection the hero.' };

const WORKING: Mood = { face: 'squint', move: null };
const HAPPY: Mood = { face: 'happy', move: 'nod' };

enum Beat {
  Asked,
  Working,
  Done
}

type Look = { ms: number; version: Version; mood?: Mood };

const BEATS: Record<Beat, Look> = {
  [Beat.Asked]: { ms: 2200, version: Version.Before },
  [Beat.Working]: { ms: 1800, version: Version.Before, mood: WORKING },
  [Beat.Done]: { ms: 4200, version: Version.After, mood: HAPPY }
};

const COUNT = Object.keys(BEATS).length;

export function useChange(): Look {
  const moving = useMoving();
  const [beat, setBeat] = useState(Beat.Asked);

  useEffect(() => {
    if (!moving) {
      return;
    }

    const timer = setTimeout(() => setBeat((current) => (current + 1) % COUNT), BEATS[beat].ms);

    return () => clearTimeout(timer);
  }, [moving, beat]);

  return BEATS[moving ? beat : Beat.Done];
}

export function FirstChange({ version, shelf }: { version: Version; shelf: Shelf }) {
  const changed = version === Version.After;
  const opacity = useRef(new Animated.Value(changed ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(opacity, { toValue: changed ? 1 : 0, duration: FADE_MS, useNativeDriver: true }).start();
  }, [changed]);

  return (
    <View style={styles.all} accessible accessibilityLabel={EXAMPLE}>
      <View style={styles.all} pointerEvents="none" {...HIDDEN_FROM_READERS}>
        <View style={styles.page}>
          <NoveSite version={Version.Before} shelf={shelf} />
          <Animated.View style={[styles.over, { opacity }]}>
            <NoveSite version={Version.After} shelf={shelf} />
          </Animated.View>
        </View>
        <View style={styles.ask}>
          <ItemRow item={ASK} rowKey="ask" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { flex: 1 },
  page: { position: 'absolute', top: PAGE_TOP, right: 0, bottom: 0, left: 0, overflow: 'hidden', borderRadius: radius.lg },
  over: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  ask: { position: 'absolute', top: -BUBBLE_HALF - space.s1, right: space.s3, left: 0 }
});
