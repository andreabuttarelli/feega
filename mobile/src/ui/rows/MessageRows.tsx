import { CircleAlert, FileText, Globe, LayoutDashboard, MousePointer2, RotateCcw, ShieldQuestion, type LucideIcon } from 'lucide-react-native';
import { SentKind, sentOf } from '../../state/sent';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ItemKind, type PermissionOption, type SentImage } from '../../transport/types';
import { color, face, font, leading, radius, space } from '../../theme';
import { useBubbleFill } from '../bubble-fill';
import { DiffBlock } from '../DiffBlock';
import { Artifacts } from '../Artifacts';
import { Markdown } from '../Markdown';
import { PictureViewer } from '../PictureViewer';
import { usePicture } from '../use-picture';
import { Thumb } from '../Thumb';
import { useRow, type RowProps } from './env';

const SENT_TILE = 96;

const CHIP_ICON: Record<SentKind, LucideIcon> = {
  [SentKind.File]: FileText,
  [SentKind.Board]: LayoutDashboard,
  [SentKind.Page]: Globe,
  [SentKind.Element]: MousePointer2
};

function SentThumb({ chat, image, at, onOpen }: { chat: string; image: SentImage; at: number; onOpen: (at: number) => void }) {
  const shown = usePicture(chat, image);

  return (
    <Pressable style={styles.sentImage} onPress={() => onOpen(at)} accessibilityRole="button" accessibilityLabel={`Picture ${at + 1} you sent`}>
      {shown === null && <ActivityIndicator color={color.text3} />}
      {shown !== null && 'uri' in shown && <Image source={{ uri: shown.uri }} style={styles.sentPicture} resizeMode="cover" />}
      {shown !== null && 'reason' in shown && <Text style={styles.sentReason}>Picture not available</Text>}
    </Pressable>
  );
}

export function UserRow({ item }: RowProps<ItemKind.User>) {
  const fill = useBubbleFill();
  const { chips, text } = sentOf(item.text, item.context ?? null);
  const { chat } = useRow();
  const [looking, setLooking] = useState<number | null>(null);
  const images = item.images ?? [];

  return (
    <View style={[styles.user, fill]}>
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
      {images.length > 0 && (
        <View style={styles.sentImages}>
          {images.map((image, at) => (
            <SentThumb key={at} chat={chat} image={image} at={at} onOpen={setLooking} />
          ))}
        </View>
      )}
      {text !== '' && <Text style={styles.userText} selectable>{text}</Text>}
      {looking !== null && <PictureViewer chat={chat} images={images} start={looking} onClose={() => setLooking(null)} />}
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

export function MovedRow({ item }: RowProps<ItemKind.Moved>) {
  return <Text style={styles.note}>{`Working in ${item.project}`}</Text>;
}

export function ErrorRow({ item, rowKey }: RowProps<ItemKind.Error>) {
  const { lastKey, retry, again } = useRow();
  const action = item.unsent ? { label: 'Try again', run: again } : { label: 'Retry', run: retry };

  return (
    <View style={styles.error} accessibilityRole="alert">
      <CircleAlert size={14} color={color.errorInk} />
      <Text style={styles.errorText}>{item.text}</Text>
      {rowKey === lastKey && (
        <Pressable style={styles.retry} onPress={action.run} accessibilityRole="button" accessibilityLabel={action.label}>
          <RotateCcw size={14} color={color.text} />
          <Text style={styles.retryText}>{action.label}</Text>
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

const firstAllow = (options: PermissionOption[]) => options.find((option) => option.allows);

export function PermissionRow({ item }: RowProps<ItemKind.Permission>) {
  const { answer, who } = useRow();

  return (
    <View style={styles.permission} accessibilityRole="alert">
      <View style={styles.askHead}>
        <ShieldQuestion size={16} color={color.primary} />
        <Text style={styles.askLabel}>{who ? `${who} asks to` : 'Your agent asks to'}</Text>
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
  user: { alignSelf: 'flex-end', maxWidth: '88%', paddingVertical: space.s3, paddingHorizontal: space.s4, borderRadius: radius.lg },
  sentChips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2, marginBottom: space.s2 },
  sentChip: { flexDirection: 'row', alignItems: 'center', gap: space.s1, maxWidth: 200, paddingVertical: space.s1, paddingHorizontal: space.s2, borderRadius: radius.full, backgroundColor: color.tile },
  sentChipText: { color: color.text2, fontFamily: face.body, fontSize: font.small },
  sentImages: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2, marginBottom: space.s2 },
  sentImage: { width: SENT_TILE, height: SENT_TILE, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: radius.lg, backgroundColor: color.inputHover },
  sentPicture: { width: SENT_TILE, height: SENT_TILE },
  sentReason: { padding: space.s2, color: color.text3, fontFamily: face.body, fontSize: font.small, textAlign: 'center' },
  userText: { color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: leading.t },
  note: { color: color.text3, fontFamily: face.body, fontSize: font.label, textAlign: 'center' },
  preview: { gap: space.s2 },
  route: { color: color.text3, fontFamily: face.body, fontSize: font.small },
  permission: { gap: space.s2, padding: space.s3, borderRadius: radius.lg, backgroundColor: color.card },
  askHead: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  askLabel: { color: color.statusInk, fontFamily: face.body, fontSize: font.small },
  askTitle: { color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  askButtons: { gap: space.s2 },
  ask: { height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  reject: { backgroundColor: color.tile },
  rejectText: { color: color.text, fontSize: font.body, fontFamily: face.strong },
  allow: { backgroundColor: color.primary },
  allowText: { color: color.primaryInk, fontSize: font.body, fontFamily: face.strong },
  error: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s2 },
  errorText: { flex: 1, minWidth: '60%', color: color.errorInk, fontFamily: face.body, fontSize: font.label },
  retry: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44, paddingHorizontal: space.s3, borderRadius: radius.lg, backgroundColor: color.tile },
  retryText: { color: color.text, fontSize: font.label, fontFamily: face.strong }
});
