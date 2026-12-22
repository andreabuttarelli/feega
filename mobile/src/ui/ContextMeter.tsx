import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tone, compactTokens, contextRows, toneOf, usedPercent, type Usage } from '../state/usage';
import { color, face, font, radius, space } from '../theme';
import { Sheet } from './Sheet';
import { TAP } from './SheetRow';

const TONE_COLOR: Record<Tone, string> = { [Tone.Ok]: color.online, [Tone.Warn]: color.statusInk, [Tone.Danger]: color.primary };

const FREE_COLOR = color.lineStrong;

type Props = { usage: Usage; model: string | null };

export function ContextMeter({ usage, model }: Props) {
  const [open, setOpen] = useState(false);
  const percent = usedPercent(usage);
  const tint = TONE_COLOR[toneOf(percent)];

  return (
    <>
      <Pressable style={styles.tap} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Context ${percent} percent used. Show the breakdown`}>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${percent}%`, backgroundColor: tint }]} />
        </View>
        <Text style={styles.percent}>{percent}%</Text>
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
  tap: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TAP, minWidth: TAP, paddingHorizontal: space.s2 },
  track: { width: 22, height: 4, borderRadius: radius.full, backgroundColor: color.lineStrong, overflow: 'hidden' },
  fill: { height: 4, borderRadius: radius.full },
  percent: { color: color.text2, fontFamily: face.body, fontSize: font.md },
  model: { color: color.text2, fontFamily: face.body, fontSize: font.sub },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  big: { color: color.text, fontFamily: face.strong, fontSize: font.card },
  bar: { flexDirection: 'row', height: 8, borderRadius: radius.full, overflow: 'hidden', backgroundColor: color.lineStrong },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP },
  swatch: { width: 10, height: 10, borderRadius: radius.full },
  name: { flex: 1, color: color.text, fontFamily: face.body, fontSize: font.body },
  num: { color: color.text2, fontFamily: face.body, fontSize: font.sub },
  share: { width: 44, textAlign: 'right' }
});
