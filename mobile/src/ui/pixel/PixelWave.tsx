import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { DOT, EYE_HEIGHT, EYE_WIDTH, FACE_SIZE, TONE_RGB, WaveMood, waveOf, type Frame, type Stage } from '../../../../packages/pixel-wave/src/wave';
import { radius } from '../../theme';
import { useMoving } from './use-moving';

const STILL_SECONDS = 3;
const FRAME_MS = 1000 / 12;
const FEEGO_BLUE = '#1f5eff';
const GLOW_RADIUS = 35;
const GLOW_OPACITY = 0.35;
const EYE_LEFT = 32;
const EYE_RIGHT = 52;
const EYE_TOP = 33;
const EYE_ROUND = 7;

const pathOf = (rects: Float32Array): string => {
  let d = '';
  for (let at = 0; at < rects.length; at += 2) {
    d += `M${rects[at]} ${rects[at + 1]}h${DOT}v${DOT}h-${DOT}z`;
  }

  return d;
};

export function PixelWave({ stage, mood = WaveMood.Waiting }: { stage: Stage; mood?: WaveMood }) {
  const moving = useMoving();
  const wave = useMemo(() => waveOf(mood, stage), [mood, stage.width]);
  const [frame, setFrame] = useState<Frame>(() => wave.frame(STILL_SECONDS));

  useEffect(() => {
    if (!moving) {
      setFrame(wave.frame(STILL_SECONDS));

      return;
    }

    const started = Date.now();
    const timer = setInterval(() => setFrame(wave.frame((Date.now() - started) / 1000 + STILL_SECONDS)), FRAME_MS);

    return () => clearInterval(timer);
  }, [moving, wave]);

  return (
    <View style={{ width: stage.width, height: stage.height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={stage.width} height={stage.height}>
        {frame.groups.map((group) => {
          const { r, g, b } = TONE_RGB[group.tone];

          return <Path key={`${group.tone}${group.alpha}`} d={pathOf(group.rects)} fill={`rgb(${r},${g},${b})`} fillOpacity={group.alpha} />;
        })}
      </Svg>
      <View style={[styles.face, { left: stage.cx - FACE_SIZE / 2, top: stage.cy - FACE_SIZE / 2 }]}>
        <View style={[styles.eye, { left: EYE_LEFT, transform: [{ translateX: frame.eye.x }, { translateY: frame.eye.y }] }]} />
        <View style={[styles.eye, { left: EYE_RIGHT, transform: [{ translateX: frame.eye.x }, { translateY: frame.eye.y }] }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  face: { position: 'absolute', width: FACE_SIZE, height: FACE_SIZE, borderRadius: radius.full, backgroundColor: FEEGO_BLUE, shadowColor: FEEGO_BLUE, shadowOpacity: GLOW_OPACITY, shadowRadius: GLOW_RADIUS, shadowOffset: { width: 0, height: 0 } },
  eye: { position: 'absolute', top: EYE_TOP, width: EYE_WIDTH, height: EYE_HEIGHT, borderRadius: EYE_ROUND, backgroundColor: '#ffffff' }
});
