import * as Clipboard from 'expo-clipboard';
import { Check, Copy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { TAP, color, radius, space, type } from '../theme';

const ICON = 16;
const COPIED_MS = 1500;

export function CommandLine({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await Clipboard.setStringAsync(command);
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_MS);
  };

  return (
    <Pressable style={styles.line} onPress={() => void copy()} accessibilityRole="button" accessibilityLabel={`Copy ${command}`}>
      <Text style={styles.text}>{command}</Text>
      {copied ? <Check size={ICON} color={color.text} /> : <Copy size={ICON} color={color.text2} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP + space.s1, paddingHorizontal: space.s4, borderRadius: radius.md, backgroundColor: color.tile },
  text: { ...type.mono, flex: 1 }
});
