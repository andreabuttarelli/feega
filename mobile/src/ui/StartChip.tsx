import { ChevronDown, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';
import { TAP, color, radius, space, type } from '../theme';

const HEIGHT = 32;
const REACH = (TAP - HEIGHT) / 2;
const ICON = 14;

type Props = { icon: LucideIcon; text: string; label: string; onPress?: () => void };

export function StartChip({ icon: Icon, text, label, onPress }: Props) {
  return (
    <Pressable hitSlop={{ top: REACH, bottom: REACH }} style={({ pressed }) => [styles.chip, pressed && styles.pressed]} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={label}>
      <Icon size={ICON} color={color.text2} />
      <Text style={styles.text} numberOfLines={1}>{text}</Text>
      {onPress ? <ChevronDown size={ICON} color={color.text2} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.s2, height: HEIGHT, maxWidth: '100%', paddingHorizontal: space.s3, borderRadius: radius.full, backgroundColor: color.card },
  pressed: { opacity: 0.6 },
  text: { ...type.small, color: color.text2, flexShrink: 1 }
});
