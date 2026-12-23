import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, AppState, Image, StyleSheet } from 'react-native';
import { BOX_COLORS, BOX_COLS, BOX_FPS, BOX_ROWS, boxCells } from '../../../../packages/pixel-art/src/feego-box';
import { cellsToPixels, indexedBmp } from './bmp';

const CELL_PX = 6;
const SHOWN_CELL = 4;
const WIDTH = BOX_COLS * CELL_PX;
const HEIGHT = BOX_ROWS * CELL_PX;
const STILL_SECONDS = 2;
const FRAME_MS = 1000 / BOX_FPS;

const frameUri = (seconds: number): string => `data:image/bmp;base64,${indexedBmp(WIDTH, HEIGHT, BOX_COLORS, cellsToPixels(boxCells(seconds), BOX_COLS, BOX_ROWS, CELL_PX))}`;

function useMoving(): boolean {
  const [focused, setFocused] = useState(true);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [still, setStill] = useState(false);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    void AccessibilityInfo.isReduceMotionEnabled().then(setStill);
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);

    return () => (sub.remove(), motion.remove());
  }, []);

  useFocusEffect(useCallback(() => (setFocused(true), () => setFocused(false)), []));

  return focused && active && !still;
}

export function PixelBox() {
  const moving = useMoving();
  const [uri, setUri] = useState(() => frameUri(STILL_SECONDS));

  useEffect(() => {
    if (!moving) {
      setUri(frameUri(STILL_SECONDS));

      return;
    }

    const started = Date.now();
    const timer = setInterval(() => setUri(frameUri((Date.now() - started) / 1000 + STILL_SECONDS)), FRAME_MS);

    return () => clearInterval(timer);
  }, [moving]);

  return <Image source={{ uri }} style={styles.art} resizeMode="stretch" fadeDuration={0} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}

const styles = StyleSheet.create({
  art: { width: BOX_COLS * SHOWN_CELL, height: BOX_ROWS * SHOWN_CELL }
});
