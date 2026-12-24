import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';

export function useMoving(): boolean {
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
