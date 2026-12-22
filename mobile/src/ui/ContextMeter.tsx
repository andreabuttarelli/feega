import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Tone, compactTokens, contextRows, numberShown, toneOf, usedPercent, type Usage } from '../state/usage';
import { color, face, font, radius, space } from '../theme';
import { Sheet } from './Sheet';
import { TAP } from './SheetRow';

const TONE_COLOR: Record<Tone, string> = { [Tone.Ok]: color.online, [Tone.Warn]: color.statusInk, [Tone.Danger]: color.primary };

const RING = 20;
const STROKE = 3;
const RADIUS = (RING - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const FREE_COLOR = color.lineStrong;

type Props = { usage: Usage; model: string | null };

export function ContextMeter({ usage, model }: Props) {
  const [open, setOpen] = useState(false);
  const percent = usedPercent(usage);
  const tint = TONE_COLOR[toneOf(percent)];

  return (
    <>
      <Pressable style={styles.tap} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Context ${percent} percent used. Show the breakdown`}>
        <Svg width={RING} height={RING}>
          <Circle cx={RING / 2} cy={RING / 2} r={RADIUS} stroke={color.lineStrong} strokeWidth={STROKE} fill="none" />
          <Circle cx={RING / 2} cy={RING / 2} r={RADIUS} stroke={tint} strokeWidth={STROKE} fill="none" strokeLinecap="round" strokeDasharray={`${(CIRCUMFERENCE * percent) / 100} ${CIRCUMFERENCE}`} transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />
        </Svg>
        {numberShown(percent) ? <Text style={[styles.percent, { color: tint }]}>{percent}%</Text> : null}
      </Pressable>
      {open ? <ContextSheet usage={usage} model={model} tint={tint} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

type SheetProps = { usage: Usage; model: string | null; tint: string; onClose: () => void };

function ContextSheet({ usage, model, tint, onClose }: SheetProps) {
  const percent = usedPercent(usage);
  const rows = contextRows(usage);
  const swatch = [tint, FREE_COLOR];

  return (
    <Sheet title="Context" onClose={onClose}>
      {model ? <Text style={styles.model}>{model}</Text> : null}
      <View style={styles.total}>
        <Text style={styles.big}>{percent}% used</Text>
        <Text style={styles.num}>{compactTokens(usage.used)} / {compactTokens(usage.size)}</Text>
      </View>
      <View style={styles.bar} accessibilityLabel={`${percent} percent of the context is used`}>
        {rows.map((row, at) => (row.tokens > 0 ? <View key={row.name} style={{ flexGrow: row.tokens, backgroundColor: swatch[at] }} /> : null))}
      </View>
      {rows.map((row, at) => (
        <View key={row.name} style={styles.row}>
          <View style={[styles.swatch, { backgroundColor: swatch[at] }]} />
          <Text style={styles.name}>{row.name}</Text>
          <Text style={styles.num}>{compactTokens(row.tokens)}</Text>
          <Text style={[styles.num, styles.share]}>{row.percent}%</Text>
        </View>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s1, minHeight: TAP, minWidth: TAP, paddingHorizontal: space.s1, flexShrink: 0 },
  percent: { color: color.text2, fontFamily: face.body, fontSize: font.label },
  model: { color: color.text2, fontFamily: face.body, fontSize: font.body },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  big: { color: color.text, fontFamily: face.strong, fontSize: font.title },
  bar: { flexDirection: 'row', height: 8, borderRadius: radius.full, overflow: 'hidden', backgroundColor: color.lineStrong },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP },
  swatch: { width: 10, height: 10, borderRadius: radius.full },
  name: { flex: 1, color: color.text, fontFamily: face.body, fontSize: font.body },
  num: { color: color.text2, fontFamily: face.body, fontSize: font.body },
  share: { width: 44, textAlign: 'right' }
});
