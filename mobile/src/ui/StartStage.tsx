import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '../theme';
import { BUTTON_HEIGHT } from './Button';
import { FeegoFace } from './FeegoFace';
import { HIDDEN_FROM_READERS } from './hidden';
import { LegalLine } from './LegalLine';
import { QuietLinks } from './QuietLinks';
import { Stage } from './Stage';
import type { Mood } from './use-living-face';

const FACES = [
  { below: 720, size: 96 },
  { below: 1000, size: 168 },
  { below: Infinity, size: 224 }
];

export enum Lower {
  SignIn = 'sign-in',
  Whole = 'whole'
}

type Props = { title: string; note: string; mood?: Mood; lower?: Lower; rows?: number; skip?: () => void; children: ReactNode };

export function StartStage({ title, note, mood, lower = Lower.SignIn, rows = 0, skip, children }: Props) {
  const { height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const size = FACES.find((one) => height < one.below)!.size;
  const whole = lower === Lower.Whole;
  const foot = (
    <View style={[styles.stack, whole && styles.held]} pointerEvents={whole ? 'none' : 'auto'} {...(whole ? HIDDEN_FROM_READERS : {})}>
      <QuietLinks links={[{ label: 'Continue without an account', onPress: skip ?? (() => undefined) }]} />
      <LegalLine />
    </View>
  );

  return (
    <Stage title={title} note={note} art={<View style={styles.face}><FeegoFace size={size} mood={mood} /></View>}>
      {whole ? (
        <View style={styles.stack}>
          <View style={{ height: (rows + 1) * BUTTON_HEIGHT + rows * space.s2 }} />
          {foot}
          <View style={[styles.whole, { bottom: Math.max(bottom, space.s4) - Math.max(bottom, space.gutter) }]}>{children}</View>
        </View>
      ) : (
        <>
          {children}
          {foot}
        </>
      )}
    </Stage>
  );
}

const styles = StyleSheet.create({
  face: { alignItems: 'center' },
  stack: { gap: space.s2 },
  held: { opacity: 0 },
  whole: { position: 'absolute', top: 0, right: 0, left: 0, gap: space.s4 }
});
