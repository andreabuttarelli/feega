import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { space } from '../theme';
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

type Props = { title: string; note: string; mood?: Mood; skip?: () => void; children: ReactNode };

export function StartStage({ title, note, mood, skip, children }: Props) {
  const { height } = useWindowDimensions();
  const size = FACES.find((one) => height < one.below)!.size;

  return (
    <Stage title={title} note={note} art={<View style={styles.face}><FeegoFace size={size} mood={mood} /></View>}>
      {children}
      <View style={[styles.foot, !skip && styles.held]} pointerEvents={skip ? 'auto' : 'none'} {...(skip ? {} : HIDDEN_FROM_READERS)}>
        <QuietLinks links={[{ label: 'Continue without an account', onPress: skip ?? (() => undefined) }]} />
        <LegalLine />
      </View>
    </Stage>
  );
}

const styles = StyleSheet.create({
  face: { alignItems: 'center' },
  foot: { gap: space.s2 },
  held: { opacity: 0 }
});
