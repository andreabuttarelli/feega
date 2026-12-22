import { FileText, LayoutGrid, PanelTop, X } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chip, labelOf, type Context } from '../state/context';
import { color, face, font, radius, space } from '../theme';

type Props = { chips: Context[]; onRemove: (chip: Context) => void };

const ICON = 14;

const ICONS: Record<Chip, () => React.ReactNode> = {
  [Chip.Page]: () => <PanelTop size={ICON} color={color.text2} />,
  [Chip.Board]: () => <LayoutGrid size={ICON} color={color.text2} />,
  [Chip.File]: () => <FileText size={ICON} color={color.text2} />
};

export function ContextChips({ chips, onRemove }: Props) {
  if (chips.length === 0) {
    return null;
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
      {chips.map((chip, at) => (
        <View key={`${chip.kind}:${at}:${labelOf(chip)}`} style={styles.chip}>
          {ICONS[chip.kind]()}
          <Text style={styles.label} numberOfLines={1}>{labelOf(chip)}</Text>
          <Pressable style={styles.remove} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }} onPress={() => onRemove(chip)} accessibilityRole="button" accessibilityLabel={`Remove ${labelOf(chip)}`}>
            <X size={14} color={color.text3} />
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.s2, paddingBottom: space.s1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.s2, height: 32, maxWidth: 220, paddingLeft: space.s2, borderRadius: radius.full, backgroundColor: color.inputHover },
  label: { flexShrink: 1, color: color.text, fontFamily: face.body, fontSize: font.label },
  remove: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }
});
