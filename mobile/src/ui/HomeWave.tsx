import { createContext } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Fade } from '../../../packages/pixel-wave/src/wave';
import { PixelWave } from './pixel/PixelWave';

export type Centre = { x: number; y: number };

export const WaveRoom = createContext<((centre: Centre | null) => void) | null>(null);

export function HomeWave({ centre }: { centre: Centre }) {
  const { width, height } = useWindowDimensions();

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <PixelWave stage={{ width, height, cx: centre.x, cy: centre.y, fade: Fade.Edges }} />
    </View>
  );
}
