import { Layers } from 'lucide-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';
import { swipesOf } from '../swipes/count';
import { color, face, font, radius, space, type } from '../theme';
import { useDeck } from './DeckProvider';

const HEIGHT = 40;
const ICON = 20;
const MAX_SCALE = 1.1;

export function SwipesButton({ onPress }: { onPress: () => void }) {
  const { undecided } = useDeck();

  if (undecided === 0) {
    return null;
  }

  return (
    <Pressable style={({ pressed }) => [styles.pill, pressed && styles.pressed]} hitSlop={space.s1} onPress={onPress} accessibilityRole="button">
      <Layers size={ICON} color={color.text} strokeWidth={2} />
      <Text style={styles.label} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>{swipesOf(undecided)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { height: HEIGHT, flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.card },
  pressed: { opacity: 0.8 },
  label: { ...type.label, fontFamily: face.strong, fontSize: font.body, color: color.text }
});
