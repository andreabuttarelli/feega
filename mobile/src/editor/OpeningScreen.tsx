import { StyleSheet, Text, View } from 'react-native';
import { color, face, radius, space, type } from '../theme';
import { Wait } from './Wait';
import { LEAVE_LINE, barCells, percentLine, titleOf, type Opening } from './opening';

const CELLS = 24;
const CELL_HEIGHT = 12;
const CELL_GAP = 3;
const EMPTY_CELL = '#222222';

type Props = { name: string; opening: Opening };

export function OpeningScreen({ name, opening }: Props) {
  const filled = barCells(opening.progress, CELLS);

  return (
    <View style={styles.center}>
      <Wait />
      <Text style={styles.title}>{titleOf(name)}</Text>
      <View style={styles.bar} accessibilityRole="progressbar" accessibilityLabel={opening.words}>
        {Array.from({ length: CELLS }, (_, at) => (
          <View key={at} style={[styles.cell, { backgroundColor: at < filled ? color.primary : EMPTY_CELL }]} />
        ))}
      </View>
      <View style={styles.row}>
        <Text style={styles.words}>{opening.words}</Text>
        <Text style={styles.percent}>{percentLine(opening.percent)}</Text>
      </View>
      <Text style={styles.leave}>{LEAVE_LINE}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: space.s4, paddingHorizontal: space.gutter, alignSelf: 'stretch' },
  title: { ...type.large, textAlign: 'center' },
  bar: { flexDirection: 'row', gap: CELL_GAP, alignSelf: 'stretch' },
  cell: { flex: 1, height: CELL_HEIGHT, borderRadius: radius.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch' },
  words: { ...type.body, color: color.text2 },
  percent: { ...type.body, fontFamily: face.strong, color: color.text },
  leave: { ...type.small, color: color.text3 }
});
