import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WaveMood } from '../../../packages/pixel-wave/src/wave';
import { face } from '../theme';
import { PixelWave } from '../ui/pixel/PixelWave';
import { useMoving } from '../ui/pixel/use-moving';
import { PixelBar } from './PixelBar';
import { LEAVE_LINE, barLayout, percentLine, stageOf, titleOf, type Opening } from './opening';

const BACKGROUND = '#0b0b0b';
const INK = '#f1efe9';
const STEP_INK = '#a09b92';
const LEAVE_INK = '#8b877f';
const BACK_FILL = '#1b1b1b';
const BACK_SIZE = 44;
const BACK_TOP = 12;
const BACK_LEFT = 14;
const BODY_ABOVE_BOTTOM = 116;
const LEAVE_ABOVE_BOTTOM = 12;
const READY_AT = 1;

type Props = { name: string; opening: Opening; onLeave: () => void };

export function OpeningScreen({ name, opening, onLeave }: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const moving = useMoving();
  const { left } = barLayout(width);

  return (
    <View style={styles.root} accessibilityLabel={`opening ${name}`}>
      <View style={styles.wave} pointerEvents="none">
        <PixelWave stage={stageOf(width)} mood={opening.progress >= READY_AT ? WaveMood.Done : WaveMood.Waiting} />
      </View>
      <Pressable style={[styles.back, { top: insets.top + BACK_TOP }]} onPress={onLeave} accessibilityRole="button" accessibilityLabel="Back to projects">
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M15 5l-7 7 7 7" />
        </Svg>
      </Pressable>
      <View style={[styles.body, { bottom: insets.bottom + BODY_ABOVE_BOTTOM, paddingHorizontal: left }]}>
        <Text style={styles.title} numberOfLines={2}>
          {titleOf(name)}
        </Text>
        <View style={styles.bar}>
          <PixelBar screenWidth={width} fraction={opening.progress} moving={moving} />
        </View>
        <View style={styles.line}>
          <Text style={styles.step}>{opening.words}</Text>
          <Text style={styles.percent}>{percentLine(opening.percent)}</Text>
        </View>
      </View>
      <Text style={[styles.leave, { bottom: insets.bottom + LEAVE_ABOVE_BOTTOM }]}>{LEAVE_LINE}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: BACKGROUND },
  wave: { position: 'absolute', top: 0, left: 0, right: 0 },
  back: { position: 'absolute', left: BACK_LEFT, width: BACK_SIZE, height: BACK_SIZE, borderRadius: BACK_SIZE / 2, backgroundColor: BACK_FILL, alignItems: 'center', justifyContent: 'center' },
  body: { position: 'absolute', left: 0, right: 0 },
  title: { fontFamily: face.body, fontSize: 38, lineHeight: 38, letterSpacing: -1.71, color: INK, textAlign: 'center' },
  bar: { marginTop: 26, marginBottom: 14, alignItems: 'center' },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  step: { fontFamily: face.body, fontSize: 16.5, lineHeight: 23, color: STEP_INK },
  percent: { fontFamily: face.mono, fontSize: 16.5, lineHeight: 23, color: INK },
  leave: { position: 'absolute', left: 0, right: 0, fontFamily: face.body, fontSize: 15.5, lineHeight: 22, color: LEAVE_INK, textAlign: 'center' }
});
