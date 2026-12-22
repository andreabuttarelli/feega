import { Check, ChevronDown, ChevronRight, CircleAlert, LoaderCircle } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DETAIL_RULES, ToolRows } from '../../state/detail';
import { ItemKind, ToolState } from '../../transport/types';
import { MONO, color, font, radius, space } from '../../theme';
import { DiffView } from '../DiffView';
import { Sheet, SheetSize } from '../Sheet';
import { Spin } from '../Spin';
import { useRow, type RowProps } from './env';

const ICON: Record<ToolState, () => React.ReactNode> = {
  [ToolState.Running]: () => (
    <Spin>
      <LoaderCircle size={13} color={color.text2} />
    </Spin>
  ),
  [ToolState.Done]: () => <Check size={13} color={color.done} />,
  [ToolState.Failed]: () => <CircleAlert size={13} color={color.orange} />
};

const NESTED_INDENT = space.gutter;

export function ToolRow({ item, rowKey }: RowProps<ItemKind.Tool>) {
  const { detail, steps, opened, toggleSteps } = useRow();
  const inside = steps[rowKey] ?? 0;
  const [open, setOpen] = useState(false);
  const { tool } = item;
  const hasMore = tool.diffs.length > 0 || tool.command !== null;
  const inline = DETAIL_RULES[detail].tools === ToolRows.Full;

  return (
    <View style={[styles.wrap, tool.parent !== null && { marginLeft: NESTED_INDENT }]}>
      <Pressable style={styles.tool} onPress={() => hasMore && setOpen(true)} accessibilityRole={hasMore ? 'button' : undefined} accessibilityLabel={tool.title}>
        <View style={styles.status}>{ICON[tool.state]()}</View>
        <Text style={styles.title} numberOfLines={1}>{tool.title}</Text>
        {hasMore && <ChevronRight size={14} color={color.text3} />}
      </Pressable>
      {inside > 0 && (
        <Pressable style={styles.steps} onPress={() => toggleSteps(rowKey)} accessibilityRole="button" accessibilityLabel={`${opened.has(rowKey) ? 'Hide' : 'Show'} ${inside} ${inside === 1 ? 'step' : 'steps'} of this subagent`} accessibilityState={{ expanded: opened.has(rowKey) }}>
          {opened.has(rowKey) ? <ChevronDown size={14} color={color.text3} /> : <ChevronRight size={14} color={color.text3} />}
          <Text style={styles.stepsText}>{`${inside} ${inside === 1 ? 'step' : 'steps'}`}</Text>
        </Pressable>
      )}
      {inline && tool.command !== null && <Text style={styles.command} numberOfLines={3}>$ {tool.command}</Text>}
      {inline && tool.diffs.slice(0, 1).map((diff) => <DiffView key={diff.path} diff={diff} />)}
      {open && (
        <Sheet title={tool.title} onClose={() => setOpen(false)} size={SheetSize.Tall}>
          {tool.command !== null && <Text style={styles.command}>$ {tool.command}</Text>}
          {tool.diffs.map((diff) => (
            <DiffView key={diff.path} diff={diff} />
          ))}
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.s2 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44, paddingHorizontal: space.s3, borderRadius: radius.sm, backgroundColor: color.input },
  steps: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44, paddingHorizontal: space.s3 },
  stepsText: { color: color.text3, fontSize: font.label },
  status: { width: 14, alignItems: 'center' },
  title: { flex: 1, color: color.text2, fontSize: font.label },
  command: { padding: space.s2, borderRadius: radius.sm, backgroundColor: color.panel, color: color.text2, fontFamily: MONO, fontSize: font.small }
});
