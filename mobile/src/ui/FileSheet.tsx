import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { windowOf } from '../state/file-window';
import type { FileAt } from '../state/links';
import { relativeTo } from '../state/project-path';
import { useTransport } from '../transport/context';
import { MONO, color, face, font, leading, radius, space } from '../theme';
import { Sheet, SheetSize } from './Sheet';
import { useRow } from './rows/env';
import { Load, useFile } from './use-file';

const nameOf = (path: string): string => path.split('/').at(-1) ?? path;

const FIRST_LINE = 1;

function Lines({ text, line }: { text: string; line: number }) {
  const shown = useMemo(() => windowOf(text, line), [text, line]);

  return (
    <View style={styles.code} accessibilityLabel="File text">
      {shown.above > 0 && <Text style={styles.gap}>{`${shown.above} lines above`}</Text>}
      {shown.lines.map((one) => (
        <View key={one.n} style={[styles.line, one.n === line && styles.hit]} accessibilityLabel={one.n === line ? `Line ${one.n}, the one named` : undefined}>
          <Text style={styles.number}>{one.n}</Text>
          <Text style={styles.text}>{one.text === '' ? ' ' : one.text}</Text>
        </View>
      ))}
      {shown.below > 0 && <Text style={styles.gap}>{`${shown.below} lines below`}</Text>}
    </View>
  );
}

export function FileSheet({ at, onClose }: { at: FileAt; onClose: () => void }) {
  const transport = useTransport();
  const { chat, cwd } = useRow();
  const line = at.line ?? FIRST_LINE;
  const { loaded, retry } = useFile(chat, at.path, line);

  return (
    <Sheet title={nameOf(at.path)} size={SheetSize.Tall} onClose={onClose}>
      <Text style={styles.path} selectable>{relativeTo(cwd, at.path)}{at.line === null ? '' : `:${at.line}`}</Text>
      {loaded.load === Load.Loading && <ActivityIndicator color={color.text3} />}
      {loaded.load === Load.Failed && (
        <View style={styles.refusal} accessibilityRole="alert">
          <Text style={styles.reason}>{loaded.reason}</Text>
          {!loaded.private && (
            <Pressable style={styles.button} onPress={retry} accessibilityRole="button" accessibilityLabel="Try again">
              <Text style={styles.buttonText}>Try again</Text>
            </Pressable>
          )}
        </View>
      )}
      {loaded.load === Load.Shown && <Lines text={loaded.view.data} line={line} />}
      {!(loaded.load === Load.Failed && loaded.private) && (
        <Pressable style={styles.button} onPress={() => transport.showOnComputer(chat, at.path, line)} accessibilityRole="button" accessibilityLabel="Show on computer">
          <Text style={styles.buttonText}>Show on computer</Text>
        </Pressable>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  path: { color: color.text2, fontFamily: MONO, fontSize: font.label },
  code: { borderRadius: radius.sm, backgroundColor: color.input, paddingVertical: space.s2, overflow: 'hidden' },
  line: { flexDirection: 'row', gap: space.s2, paddingHorizontal: space.s2, minHeight: 20 },
  hit: { backgroundColor: color.accentSoft },
  number: { width: 36, color: color.text3, fontFamily: MONO, fontSize: font.small, textAlign: 'right', lineHeight: leading.m },
  text: { flex: 1, color: color.text, fontFamily: MONO, fontSize: font.small, lineHeight: leading.m },
  gap: { color: color.text3, fontFamily: face.body, fontSize: font.small, paddingHorizontal: space.s3, paddingVertical: space.s1 },
  refusal: { gap: space.s3 },
  reason: { color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  button: { height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, backgroundColor: color.tile },
  buttonText: { color: color.text, fontSize: font.body, fontFamily: face.strong }
});
