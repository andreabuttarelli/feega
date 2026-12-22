import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { lineOf } from '../state/upgrade';
import { useTransport } from '../transport/context';
import type { ChatSetup } from '../transport/types';
import { color, face, font, radius, space } from '../theme';
import { TAP } from './SheetRow';
import { dismissed } from './upgrade-dismissed';

type Props = { thread: string; setup: ChatSetup | null };

export function UpgradeLine({ thread, setup }: Props) {
  const transport = useTransport();
  const [, hide] = useState(0);
  const line = setup ? lineOf(setup.upgrade, setup.provider, dismissed) : null;

  if (!line) {
    return null;
  }

  return (
    <View style={styles.line}>
      <Text style={styles.text} numberOfLines={2}>{line.text}</Text>
      {line.action ? (
        <Pressable style={styles.tap} onPress={() => void transport.upgrade(thread)} accessibilityRole="button" accessibilityLabel={`${line.action} model`}>
          <Text style={styles.action}>{line.action}</Text>
        </Pressable>
      ) : null}
      {line.dismissible ? (
        <Pressable style={styles.tap} onPress={() => (dismissed.add(line.key), hide((n) => n + 1))} accessibilityRole="button" accessibilityLabel="Dismiss">
          <Text style={styles.dismiss}>Not now</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', minHeight: TAP, marginHorizontal: space.gutter, paddingLeft: space.s3, borderRadius: radius.lg, backgroundColor: color.onlineRing },
  text: { flex: 1, color: color.text, fontFamily: face.body, fontSize: font.body, paddingVertical: space.s2 },
  tap: { minHeight: TAP, minWidth: TAP, paddingHorizontal: space.s3, alignItems: 'center', justifyContent: 'center' },
  action: { color: color.text, fontFamily: face.strong, fontSize: font.body },
  dismiss: { color: color.text2, fontFamily: face.body, fontSize: font.label }
});
