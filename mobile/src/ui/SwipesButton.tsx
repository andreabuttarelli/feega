import { router } from 'expo-router';
import { Layers } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, face, radius, space, type } from '../theme';
import { useDeck } from './DeckProvider';

const SIZE = 52;
const ICON = 22;
const BADGE = 20;

export function SwipesButton() {
  const { waiting } = useDeck();

  if (waiting === 0) {
    return null;
  }

  return (
    <Pressable style={styles.button} onPress={() => router.push('/swipes')} accessibilityRole="button" accessibilityLabel={`Swipes, ${waiting} waiting`}>
      <Layers size={ICON} color={color.text} strokeWidth={2} />
      <View style={styles.badge}>
        <Text style={styles.count}>{waiting}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card },
  badge: { position: 'absolute', top: -space.s1, right: -space.s1, minWidth: BADGE, height: BADGE, paddingHorizontal: space.s1, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color.feego },
  count: { ...type.small, fontFamily: face.strong, color: color.primaryInk, lineHeight: BADGE }
});
