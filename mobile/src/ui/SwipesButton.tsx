import { Layers } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, face, radius, space, type } from '../theme';
import { countOf } from '../swipes/count';
import { useDeck } from './DeckProvider';

const SIZE = 40;
const ICON = 20;
const BADGE = 18;

export function SwipesButton({ onPress }: { onPress: () => void }) {
  const { undecided } = useDeck();

  if (undecided === 0) {
    return null;
  }

  return (
    <Pressable style={styles.button} hitSlop={space.s1} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Show ${countOf(undecided)}`}>
      <Layers size={ICON} color={color.text} strokeWidth={2} />
      <View style={styles.badge}>
        <Text style={styles.count}>{undecided}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card },
  badge: { position: 'absolute', top: 0, right: -space.s1, minWidth: BADGE, height: BADGE, paddingHorizontal: space.s1, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color.feego },
  count: { ...type.small, fontFamily: face.strong, color: color.primaryInk, lineHeight: BADGE }
});
