import { ArrowUp } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PROMPT_PLACEHOLDER } from '../../../packages/chat-mirror/src/prompt';
import { BAR_MARGIN } from '../state/float-bar';
import { color, face, font, radius, space } from '../theme';
import { barLook } from './bar-look';
import { BarFade } from './FloatingBar';

export enum BarGround {
  Faded = 'faded',
  Clear = 'clear'
}

const ARROW = 18;
const KNOB = 42;
const MAX_SCALE = 1.2;

type Props = {
  lead?: ReactNode;
  ground?: BarGround;
  above?: ReactNode;
  onAbove: (height: number) => void;
  lift: number;
  onPress: () => void;
};

export function AskBar({ lead, ground = BarGround.Faded, above, onAbove, lift, onPress }: Props) {
  const [height, setHeight] = useState(0);
  const measured = (next: number) => (setHeight(next), onAbove(next));

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: lift }]}>
      {ground === BarGround.Faded ? <BarFade lift={lift} above={height} /> : null}
      <View pointerEvents="box-none" style={styles.above} onLayout={(event) => measured(event.nativeEvent.layout.height)}>
        {above}
      </View>
      <View pointerEvents="box-none" style={styles.row}>
        {lead}
        <Pressable style={styles.pill} onPress={onPress} accessibilityRole="button" accessibilityLabel="New chat">
          <Text style={styles.placeholder} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>
            {PROMPT_PLACEHOLDER}
          </Text>
          <View style={styles.send}>
            <ArrowUp size={ARROW} color={color.accentInk} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  above: { gap: space.s2, paddingHorizontal: BAR_MARGIN },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingTop: space.s2, paddingHorizontal: BAR_MARGIN },
  pill: { ...barLook, flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingLeft: space.s4, paddingRight: space.s1 },
  placeholder: { flex: 1, minWidth: 0, color: color.text3, fontFamily: face.body, fontSize: font.field },
  send: { width: KNOB, height: KNOB, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.primary }
});
