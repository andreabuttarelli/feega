import { ChevronDown } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, face, space } from '../../theme';
import { Markdown } from '../Markdown';
import { Dissolve } from './Dissolve';
import type { CardData } from './types';

const GLANCE_HEIGHT = 300;
const BAR_HEIGHT = 10;
const DISSOLVE = 96;

export type BarRow = { label: string; value: number };

export function Bars({ rows, caption }: { rows: BarRow[]; caption: string }) {
  const most = Math.max(...rows.map((row) => row.value), 1);

  return (
    <View style={styles.bars}>
      <Text style={styles.caption}>{caption}</Text>
      {rows.map((row) => (
        <View key={row.label} style={styles.barRow}>
          <Text style={styles.barLabel} numberOfLines={1}>{row.label}</Text>
          <View style={styles.track}>
            <View style={[styles.bar, { width: `${(row.value / most) * 100}%` }]} />
          </View>
          <Text style={styles.barValue}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}

type Props = { card: CardData; rows: BarRow[]; caption: string; onClose: () => void };

export function CardDetails({ card, rows, caption, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.s12 }} showsVerticalScrollIndicator={false}>
        <View style={{ width, height: GLANCE_HEIGHT + insets.top }}>
          {card.hero({ width, height: GLANCE_HEIGHT + insets.top, clear: insets.top + 62 })}
          <View style={styles.fade}>
            <Dissolve width={width} height={DISSOLVE} cell={12} ground="#080808" />
          </View>
        </View>
        <View style={styles.sheet}>
          <Text style={styles.kicker} numberOfLines={1}>{card.title}</Text>
          <Bars rows={rows} caption={caption} />
          <Markdown source={card.details} />
        </View>
      </ScrollView>
      <Pressable style={[styles.close, { top: insets.top + space.s2 }]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Back to the card">
        <ChevronDown size={24} color={color.bright} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#080808' },
  close: { position: 'absolute', left: space.s3, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,8,8,0.7)' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  sheet: { marginTop: -space.s6, paddingHorizontal: space.gutter, paddingTop: space.gutter, gap: space.s6, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#080808' },
  kicker: { fontFamily: face.strong, fontSize: 12, lineHeight: 16, letterSpacing: 0.4, textTransform: 'uppercase', color: color.text2 },
  bars: { gap: space.s2 },
  caption: { fontFamily: face.strong, fontSize: 13, color: color.bright },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  barLabel: { width: 118, fontFamily: face.body, fontSize: 12, color: color.text2 },
  track: { flex: 1, height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, backgroundColor: '#1a1a1a' },
  bar: { height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, backgroundColor: color.primary },
  barValue: { width: 28, textAlign: 'right', fontFamily: face.strong, fontSize: 12, color: color.bright }
});
