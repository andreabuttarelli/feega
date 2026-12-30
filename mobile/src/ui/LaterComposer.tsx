import { Mic, Plus } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { SHELL_TOKENS } from '../../../packages/desktop-ui/src/shell';
import { radius, space, type } from '../theme';

const PILL = 40;
const KNOB = 28;
const LATER_OPACITY = 0.6;
const HINT = 'ask me anything';

export function LaterComposer() {
  return (
    <View style={styles.pill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.knob}>
        <Plus size={SHELL_TOKENS.icon} color={SHELL_TOKENS.text2} />
      </View>
      <Text style={styles.hint} numberOfLines={1}>{HINT}</Text>
      <View style={styles.knob}>
        <Mic size={SHELL_TOKENS.icon} color={SHELL_TOKENS.text2} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { height: PILL, flexDirection: 'row', alignItems: 'center', gap: space.s2, margin: space.s3, paddingHorizontal: (PILL - KNOB) / 2, borderRadius: radius.full, backgroundColor: SHELL_TOKENS.card, opacity: LATER_OPACITY },
  knob: { width: KNOB, height: KNOB, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: SHELL_TOKENS.raised },
  hint: { ...type.body, flex: 1, color: SHELL_TOKENS.text2 }
});
