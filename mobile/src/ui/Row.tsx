import { Check, CircleAlert, LoaderCircle, ShieldQuestion } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ItemKind, ToolState, type Item, type PermissionOption } from '../transport/types';
import { color, font, radius, space } from '../theme';
import { ProposalCard } from './ProposalCard';
import { Spin } from './Spin';
import { Thumb } from './Thumb';

const TOOL_ICON: Record<ToolState, () => React.ReactNode> = {
  [ToolState.Running]: () => (
    <Spin>
      <LoaderCircle size={13} color={color.text2} />
    </Spin>
  ),
  [ToolState.Done]: () => <Check size={13} color={color.done} />,
  [ToolState.Failed]: () => <CircleAlert size={13} color={color.orange} />
};

type Props = { item: Item; onAnswer?: (permissionId: string, optionId: string | null) => void };

const allowOf = (options: PermissionOption[]) => options.find((option) => option.allows);

const rejectOf = (options: PermissionOption[]) => options.find((option) => !option.allows);

export function Row({ item, onAnswer }: Props) {
  switch (item.kind) {
    case ItemKind.User:
      return (
        <View style={styles.user}>
          <Text style={styles.userText}>{item.text}</Text>
        </View>
      );
    case ItemKind.Agent:
      return <Text style={styles.agent}>{item.text}</Text>;
    case ItemKind.Tool:
      return (
        <View style={styles.tool}>
          <View style={styles.status}>{TOOL_ICON[item.tool.state]()}</View>
          <Text style={styles.toolTitle} numberOfLines={1}>{item.tool.title}</Text>
        </View>
      );
    case ItemKind.Preview:
      return (
        <View style={styles.preview}>
          <Thumb url={item.preview.url} title={item.preview.title} />
          <Text style={styles.route}>{item.preview.title} · {item.preview.route}</Text>
        </View>
      );
    case ItemKind.Proposal:
      return <ProposalCard proposal={item.proposal} />;
    case ItemKind.Permission:
      return (
        <View style={styles.permission} accessibilityRole="alert">
          <View style={styles.askHead}>
            <ShieldQuestion size={16} color={color.primary} />
            <Text style={styles.askLabel}>The agent asks to</Text>
          </View>
          <Text style={styles.askTitle}>{item.title}</Text>
          <View style={styles.askButtons}>
            <Pressable style={[styles.ask, styles.reject]} accessibilityRole="button" accessibilityLabel="Reject" onPress={() => onAnswer?.(item.id, rejectOf(item.options)?.id ?? null)}>
              <Text style={styles.rejectText}>Reject</Text>
            </Pressable>
            <Pressable style={[styles.ask, styles.allow]} accessibilityRole="button" accessibilityLabel="Allow" onPress={() => onAnswer?.(item.id, allowOf(item.options)?.id ?? null)}>
              <Text style={styles.allowText}>Allow</Text>
            </Pressable>
          </View>
        </View>
      );
    case ItemKind.Error:
      return (
        <View style={styles.error}>
          <CircleAlert size={14} color={color.orange} />
          <Text style={styles.errorText}>{item.text}</Text>
        </View>
      );
    case ItemKind.Note:
      return <Text style={styles.note}>{item.text}</Text>;
  }
}

const styles = StyleSheet.create({
  user: { alignSelf: 'flex-end', maxWidth: '90%', paddingVertical: space.s2, paddingHorizontal: space.s3, borderRadius: radius.md, backgroundColor: color.input },
  userText: { color: color.text, fontSize: font.body, lineHeight: 24 },
  agent: { color: color.text, fontSize: font.body, lineHeight: 24 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: space.s2, borderRadius: radius.md, backgroundColor: color.input },
  status: { width: 14, alignItems: 'center' },
  toolTitle: { flex: 1, color: color.text2, fontSize: font.md },
  preview: { gap: 6, padding: space.s2, borderRadius: radius.md, borderWidth: 1, borderColor: color.divider, backgroundColor: color.input },
  route: { color: color.text3, fontSize: font.xs },
  permission: { gap: space.s2, padding: space.s3, borderRadius: radius.group, borderWidth: 1, borderColor: color.primary, backgroundColor: color.statusBg },
  askHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  askLabel: { color: color.statusInk, fontSize: font.sm },
  askTitle: { color: color.text, fontSize: font.body, lineHeight: 22 },
  askButtons: { flexDirection: 'row', gap: space.s2 },
  ask: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg },
  reject: { backgroundColor: color.tile },
  rejectText: { color: color.text, fontSize: font.body, fontWeight: '600' },
  allow: { backgroundColor: color.primary },
  allowText: { color: color.primaryInk, fontSize: font.body, fontWeight: '600' },
  error: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  errorText: { flex: 1, color: color.orange, fontSize: font.md },
  note: { color: color.text3, fontSize: font.md, textAlign: 'center' }
});
