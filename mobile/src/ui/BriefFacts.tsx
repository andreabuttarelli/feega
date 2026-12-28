import { ArrowRight, Hourglass, Lock, Send, Undo2 } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { CardKind, Sign, signOf } from '../../../packages/swipe-model/src';
import type { Brief } from '../transport/types';
import { color, face, stageColor, stageFont, stageLeading, stageSize, stageSpace } from './tokens';

const SIGN_ICON = {
  [Sign.Undoable]: Undo2,
  [Sign.Held]: Hourglass,
  [Sign.Leaves]: Send,
  [Sign.Permanent]: Lock
} as const;

const SIGN_INK: Record<Sign, string> = {
  [Sign.Undoable]: color.text2,
  [Sign.Held]: color.text2,
  [Sign.Leaves]: stageColor.warm,
  [Sign.Permanent]: stageColor.warm
};

type Props = { brief: Brief; kind?: CardKind; lines?: number; maxScale?: number };

export function BriefFacts({ brief, kind = CardKind.PageChange, lines, maxScale }: Props) {
  const sign = signOf(kind);
  const Mark = SIGN_ICON[sign];
  const ink = SIGN_INK[sign];

  return (
    <View style={styles.facts}>
      <View style={styles.row}>
        <View style={styles.icon}>
          <ArrowRight size={stageSize.icon} color={color.bright} strokeWidth={2.4} />
        </View>
        <Text style={styles.yes} numberOfLines={lines} maxFontSizeMultiplier={maxScale}>{brief.onYes}</Text>
      </View>
      <View style={styles.row}>
        <View style={styles.icon}>
          <Mark size={stageSize.icon} color={ink} strokeWidth={2.2} />
        </View>
        <Text style={[styles.risk, { color: ink }]} numberOfLines={lines} maxFontSizeMultiplier={maxScale}>{brief.consequences}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  facts: { flexShrink: 1, overflow: 'hidden', gap: stageSpace.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: stageSpace.md },
  icon: { paddingTop: stageSpace.tight },
  yes: { flex: 1, fontFamily: face.body, fontSize: stageFont.yes, lineHeight: stageLeading.yes, color: stageColor.bodyInk },
  risk: { flex: 1, fontFamily: face.body, fontSize: stageFont.risk, lineHeight: stageLeading.risk }
});
