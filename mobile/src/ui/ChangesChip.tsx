import { ChevronRight, FilePen } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { Diff } from '../transport/types';
import { color, face, font, radius, space } from '../theme';
import { useBubbleFill } from './bubble-fill';
import { DiffView } from './DiffView';
import { Sheet, SheetSize } from './Sheet';

const labelOf = (count: number): string => `Changed ${count} ${count === 1 ? 'file' : 'files'}`;

export function ChangesChip({ diffs }: { diffs: Diff[] }) {
  const [open, setOpen] = useState(false);
  const fill = useBubbleFill();

  return (
    <>
      <Pressable style={[styles.chip, fill]} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={labelOf(diffs.length)}>
        <FilePen size={14} color={color.text2} />
        <Text style={styles.label}>{labelOf(diffs.length)}</Text>
        <ChevronRight size={14} color={color.text3} />
      </Pressable>
      {open && (
        <Sheet title={labelOf(diffs.length)} onClose={() => setOpen(false)} size={SheetSize.Tall}>
          {diffs.map((diff) => (
            <DiffView key={diff.path} diff={diff} />
          ))}
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44, paddingHorizontal: space.s3, borderRadius: radius.lg },
  label: { color: color.text2, fontFamily: face.body, fontSize: font.label }
});
