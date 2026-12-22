import { CircleAlert, FileText, Globe, LayoutDashboard, MousePointer2, RotateCcw, ShieldQuestion, type LucideIcon } from 'lucide-react-native';
import { SentKind, sentOf } from '../../state/sent';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ItemKind, type PermissionOption } from '../../transport/types';
import { color, font, radius, space } from '../../theme';
import { DiffBlock } from '../DiffBlock';
import { Artifacts } from '../Artifacts';
import { Markdown } from '../Markdown';
import { ProposalCard } from '../ProposalCard';
import { Thumb } from '../Thumb';
import { useRow, type RowProps } from './env';

const CHIP_ICON: Record<SentKind, LucideIcon> = {
  [SentKind.File]: FileText,
  [SentKind.Board]: LayoutDashboard,
  [SentKind.Page]: Globe,
  [SentKind.Element]: MousePointer2
};

export function UserRow({ item }: RowProps<ItemKind.User>) {
  const { chips, text } = sentOf(item.text, item.context ?? null);

  return (
    <View style={styles.user}>
      {chips.length > 0 && (
        <View style={styles.sentChips}>
          {chips.map((chip, at) => {
            const Icon = CHIP_ICON[chip.kind];

            return (
              <View key={at} style={styles.sentChip} accessibilityLabel={`Attached ${chip.kind} ${chip.label}`}>
                <Icon size={12} color={color.text2} />
                <Text style={styles.sentChipText} numberOfLines={1}>{chip.label}</Text>
              </View>
            );
          })}
        </View>
      )}
      {text !== '' && <Text style={styles.userText} selectable>{text}</Text>}
    </View>
  );
}

export function AgentRow({ item }: RowProps<ItemKind.Agent>) {
  return (
    <View style={styles.agent}>
      <Markdown source={item.text} />
      <Artifacts text={item.text} />
    </View>
  );
}

export function NoteRow({ item }: RowProps<ItemKind.Note>) {
  return <Text style={styles.note}>{item.text}</Text>;
}

export function ErrorRow({ item, rowKey }: RowProps<ItemKind.Error>) {
  const { lastKey, retry } = useRow();

  return (
    <View style={styles.error} accessibilityRole="alert">
      <CircleAlert size={14} color={color.orange} />
      <Text style={styles.errorText}>{item.text}</Text>
      {rowKey === lastKey && (
        <Pressable style={styles.retry} onPress={retry} accessibilityRole="button" accessibilityLabel="Retry">
          <RotateCcw size={14} color={color.text} />
          <Text style={styles.retryText}>Retry</Text>
        </Pressable>
      )}
    </View>
  );
}

export function PreviewRow({ item }: RowProps<ItemKind.Preview>) {
  return (
    <View style={styles.preview}>
      <Thumb url={item.preview.url} title={item.preview.title} />
      <Text style={styles.route}>{item.preview.title} · {item.preview.route}</Text>
    </View>
  );
}

export function ProposalRow({ item }: RowProps<ItemKind.Proposal>) {
  return <ProposalCard proposal={item.proposal} />;
}

const firstAllow = (options: PermissionOption[]) => options.find((option) => option.allows);

export function PermissionRow({ item }: RowProps<ItemKind.Permission>) {
  const { answer } = useRow();

  return (
    <View style={styles.permission} accessibilityRole="alert">
      <View style={styles.askHead}>
        <ShieldQuestion size={16} color={color.primary} />
        <Text style={styles.askLabel}>The agent asks to</Text>
      </View>
      <Text style={styles.askTitle}>{item.title}</Text>
      {item.diffs.map((diff) => (
        <DiffBlock key={diff.path} diff={diff} />
      ))}
      <View style={styles.askButtons}>
        {item.options.map((option) => (
          <Pressable key={option.id} style={[styles.ask, option === firstAllow(item.options) ? styles.allow : styles.reject]} accessibilityRole="button" accessibilityLabel={option.name} onPress={() => answer(item.id, option.id)}>
            <Text style={option === firstAllow(item.options) ? styles.allowText : styles.rejectText}>{option.name}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  agent: { gap: space.s2 },
  user: { alignSelf: 'flex-end', maxWidth: '90%', paddingVertical: space.s2, paddingHorizontal: space.s3, borderRadius: radius.md, backgroundColor: color.input },
  sentChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  sentChip: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 200, paddingVertical: 3, paddingHorizontal: space.s2, borderRadius: radius.full, backgroundColor: color.tile },
  sentChipText: { color: color.text2, fontSize: font.xs },
  userText: { color: color.text, fontSize: font.body, lineHeight: 24 },
  note: { color: color.text3, fontSize: font.md, textAlign: 'center' },
  preview: { gap: 6, padding: space.s2, borderRadius: radius.md, borderWidth: 1, borderColor: color.divider, backgroundColor: color.input },
  route: { color: color.text3, fontSize: font.xs },
  permission: { gap: space.s2, padding: space.s3, borderRadius: radius.group, borderWidth: 1, borderColor: color.primary, backgroundColor: color.statusBg },
  askHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  askLabel: { color: color.statusInk, fontSize: font.sm },
  askTitle: { color: color.text, fontSize: font.body, lineHeight: 22 },
  askButtons: { gap: space.s2 },
  ask: { height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg },
  reject: { backgroundColor: color.tile },
  rejectText: { color: color.text, fontSize: font.body, fontWeight: '600' },
  allow: { backgroundColor: color.primary },
  allowText: { color: color.primaryInk, fontSize: font.body, fontWeight: '600' },
  error: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  errorText: { flex: 1, minWidth: '60%', color: color.orange, fontSize: font.md },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: space.s3, borderRadius: radius.lg, backgroundColor: color.tile },
  retryText: { color: color.text, fontSize: font.md, fontWeight: '600' }
});
