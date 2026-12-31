import { Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, radius, space, type } from '../theme';

const KNOB = 24;
const TICK = 14;
const CORNER = 20;

type Props = { title: string; chosen: boolean; onPress: () => void; children: ReactNode };

export function WayCard({ title, chosen, onPress, children }: Props) {
  return (
    <Pressable style={[styles.card, chosen && styles.on]} onPress={onPress} accessibilityRole="radio" accessibilityLabel={title} accessibilityState={{ checked: chosen }}>
      <View style={styles.head}>
        <View style={[styles.knob, chosen && styles.knobOn]}>{chosen ? <Check size={TICK} color={color.primaryInk} strokeWidth={3} /> : null}</View>
        <Text style={styles.title}>{title}</Text>
      </View>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.s2, padding: space.s4, borderRadius: CORNER, borderWidth: 2, borderColor: color.card, backgroundColor: color.card },
  on: { borderColor: color.primary },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  knob: { width: KNOB, height: KNOB, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, borderWidth: 2, borderColor: color.lineStrong },
  knobOn: { borderColor: color.primary, backgroundColor: color.primary },
  title: { ...type.body, color: color.bright }
});
