import { StyleSheet, Text, View } from 'react-native';
import { Tone, compactTokens, contextRows, toneOf, usedPercent, type Usage } from '../state/usage';
import { color, face, font, radius, space } from '../theme';
import { Sheet } from './Sheet';
import { TAP } from './SheetRow';

const TONE_COLOR: Record<Tone, string> = { [Tone.Ok]: color.accent, [Tone.Warn]: color.statusInk, [Tone.Danger]: color.primary };

const FREE_COLOR = color.lineStrong;

type Props = { usage: Usage; model: string | null; onClose: () => void };

export function ContextSheet({ usage, model, onClose }: Props) {
  const percent = usedPercent(usage);
  const tint = TONE_COLOR[toneOf(percent)];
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
