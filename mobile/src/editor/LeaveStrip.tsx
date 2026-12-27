import { ChevronLeft } from 'lucide-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';
import { color, face, font, space } from '../theme';

const ICON = 18;
const STRIP = 36;

export function LeaveStrip({ onLeave }: { onLeave: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back to projects" onPress={onLeave} style={styles.strip}>
      <ChevronLeft size={ICON} color={color.text2} />
      <Text style={styles.label}>projects</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { minHeight: STRIP, flexDirection: 'row', alignItems: 'center', gap: space.s1, paddingHorizontal: space.s3, backgroundColor: color.panel },
  label: { color: color.text2, fontFamily: face.body, fontSize: font.small }
});
