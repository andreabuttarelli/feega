import { router } from 'expo-router';
import { Layers } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TAP, color, face, radius, space, type } from '../theme';
import { useDeck } from './DeckProvider';

const SIZE = 40;
const ICON = 20;
const BADGE = 18;
const HIT = (TAP - SIZE) / 2;

export function SwipesButton() {
  const { waiting } = useDeck();

  if (waiting === 0) {
    return null;
  }

  return (
    <Pressable style={styles.button} hitSlop={HIT} onPress={() => router.push('/swipes')} accessibilityRole="button" accessibilityLabel={`Swipes, ${waiting} waiting`}>
      <Layers size={ICON} color={color.text} strokeWidth={2} />
      <View style={styles.badge}>
        <Text style={styles.count}>{waiting}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card },
  badge: { position: 'absolute', top: 0, right: -space.s1, minWidth: BADGE, height: BADGE, paddingHorizontal: space.s1, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color.feego },
  count: { ...type.small, fontFamily: face.strong, color: color.primaryInk, lineHeight: BADGE }
});
