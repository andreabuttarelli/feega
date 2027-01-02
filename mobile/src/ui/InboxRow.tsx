import { Inbox } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TAP, color, face, radius, space, type } from '../theme';
import { useDeck } from './DeckProvider';

const ROW_HEIGHT = TAP + space.s1;
const ICON = 20;
const BADGE_SIZE = 22;
const PRESSED = 0.8;
const MAX_SCALE = 1.2;

export function InboxRow({ onPress }: { onPress: () => void }) {
  const { waiting } = useDeck();

  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={waiting > 0 ? `Inbox, ${waiting} waiting` : 'Inbox'}
    >
      <Inbox size={ICON} color={color.bright} strokeWidth={2} />
      <Text style={styles.label} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>Inbox</Text>
      {waiting > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.count} maxFontSizeMultiplier={MAX_SCALE}>{waiting}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    marginHorizontal: space.gutter,
    marginBottom: space.s2,
    paddingHorizontal: space.s4,
    borderRadius: radius.lg,
    backgroundColor: color.tile
  },
  pressed: { opacity: PRESSED },
  label: { ...type.body, fontFamily: face.strong, color: color.bright },
  badge: {
    marginLeft: 'auto',
    minWidth: BADGE_SIZE,
    height: BADGE_SIZE,
    paddingHorizontal: space.s2,
    borderRadius: radius.full,
    backgroundColor: color.accent,
    alignItems: 'center',
    justifyContent: 'center'
  },
  count: { ...type.small, fontFamily: face.strong, color: color.accentInk }
});
