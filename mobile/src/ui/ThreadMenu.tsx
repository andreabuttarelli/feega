import * as Linking from 'expo-linking';
import { Ellipsis } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChatDetail, DETAIL_RULES } from '../state/detail';
import { reportLink } from '../state/report-problem';
import { color, face, font, leading, radius, space } from '../theme';
import { Sheet } from './Sheet';
import { useDetail } from './use-detail';

const HINT: Record<ChatDetail, string> = {
  [ChatDetail.Conversation]: 'Messages, and a chip with the files each turn changed.',
  [ChatDetail.Steps]: 'Adds the plan and one row for every tool step.',
  [ChatDetail.Full]: 'Adds thoughts, commands and diffs.'
};

export function ThreadMenu({ chat }: { chat: string | null }) {
  const [open, setOpen] = useState(false);
  const [level, choose] = useDetail();

  return (
    <>
      <Pressable style={styles.button} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Chat options" hitSlop={4}>
        <Ellipsis size={18} color={color.text} />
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
          {chat ? (
            <Pressable style={styles.report} onPress={() => void Linking.openURL(reportLink(chat))} accessibilityRole="button" accessibilityLabel="Report a problem">
              <Text style={styles.reportText}>Report a problem</Text>
            </Pressable>
          ) : null}
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.inputHover },
  segments: { flexDirection: 'row', padding: space.s1, borderRadius: radius.lg, backgroundColor: color.panel },
  segment: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  active: { backgroundColor: color.tile },
  segmentText: { color: color.text2, fontFamily: face.body, fontSize: font.label },
  activeText: { color: color.text, fontFamily: face.strong },
  report: { height: 44, justifyContent: 'center' },
  reportText: { color: color.text, fontFamily: face.body, fontSize: font.label, textDecorationLine: 'underline' },
  hint: { color: color.text3, fontFamily: face.body, fontSize: font.label, lineHeight: leading.b, paddingBottom: space.s2 }
});
