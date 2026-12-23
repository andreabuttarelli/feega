import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TAP, color, space, type } from '../theme';
import type { QuietLink } from './QuietLinks';

const SIZE = 11;
const LINE = 14;
const HIT = (TAP - LINE) / 2;

export function FinePrint({ links }: { links: QuietLink[] }) {
  return (
    <View style={styles.row}>
      {links.map((link) => (
        <Pressable key={link.label} accessibilityRole="link" accessibilityLabel={link.label} hitSlop={{ top: HIT, bottom: HIT, left: space.s2, right: space.s2 }} onPress={link.onPress}>
          <Text style={styles.text}>{link.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: space.s4 },
  text: { ...type.small, fontSize: SIZE, lineHeight: LINE, color: color.text3 }
});
