import { Ellipsis } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChatDetail, DETAIL_RULES } from '../state/detail';
import { color, font, radius, space } from '../theme';
import { Sheet } from './Sheet';
import { useDetail } from './use-detail';

const HINT: Record<ChatDetail, string> = {
  [ChatDetail.Conversation]: 'Messages, and a chip with the files each turn changed.',
  [ChatDetail.Steps]: 'Adds the plan and one row for every tool step.',
  [ChatDetail.Full]: 'Adds thoughts, commands and diffs.'
};

export function ThreadMenu() {
  const [open, setOpen] = useState(false);
  const [level, choose] = useDetail();

  return (
    <>
      <Pressable style={styles.button} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Chat options" hitSlop={10}>
        <Ellipsis size={14} color={color.text} />
      </Pressable>
      {open && (
        <Sheet title="Chat detail" onClose={() => setOpen(false)}>
          <View style={styles.segments}>
            {Object.values(ChatDetail).map((option) => (
              <Pressable key={option} style={[styles.segment, option === level && styles.active]} onPress={() => choose(option)} accessibilityRole="button" accessibilityState={{ selected: option === level }}>
                <Text style={[styles.segmentText, option === level && styles.activeText]}>{DETAIL_RULES[option].label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.hint}>{HINT[level]} Shared with the editor on your computer.</Text>
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.inputHover },
  segments: { flexDirection: 'row', padding: 3, borderRadius: radius.lg, backgroundColor: color.panel },
  segment: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  active: { backgroundColor: color.tile },
  segmentText: { color: color.text2, fontSize: font.md },
  activeText: { color: color.text, fontWeight: '600' },
  hint: { color: color.text3, fontSize: font.md, lineHeight: 20, paddingBottom: space.s2 }
});
