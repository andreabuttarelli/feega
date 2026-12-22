import { FileText, Globe, ImageOff } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ArtifactKind, artifactsOf, previewOf, type Artifact } from '../state/artifacts';
import { pageHtml, pictureHtml } from '../state/safe-html';
import { useTransport } from '../transport/context';
import { FileShape } from '../transport/types';
import { color, font, radius, space } from '../theme';
import { Markdown } from './Markdown';
import { SafeFrame } from './SafeFrame';
import { Sheet, SheetSize } from './Sheet';
import { useRow } from './rows/env';
import { Load, useFile } from './use-file';
import { Viewer } from './Viewer';

const THUMB = 88;
const THUMB_MAX = 6;

const nameOf = (path: string): string => path.split('/').at(-1) ?? path;

function Thumb({ chat, one, open }: { chat: string; one: Artifact; open: () => void }) {
  const { loaded } = useFile(chat, one.path);

  if (loaded.load === Load.Loading) {
    return (
      <View style={styles.thumb} accessibilityLabel={`Loading ${nameOf(one.path)}`}>
        <ActivityIndicator color={color.text3} />
      </View>
    );
  }

  if (loaded.load === Load.Failed) {
    return (
      <View style={styles.thumb} accessibilityLabel={`${nameOf(one.path)} is not available`}>
        <ImageOff size={18} color={color.text3} />
        <Text style={styles.missing} numberOfLines={2}>{nameOf(one.path)}</Text>
      </View>
    );
  }

  const { view } = loaded;

  return (
    <Pressable style={styles.thumb} onPress={open} accessibilityRole="imagebutton" accessibilityLabel={`Open ${nameOf(one.path)}`}>
      {view.shape === FileShape.Svg ? (
        <View pointerEvents="none" style={styles.fill}>
          <SafeFrame html={pictureHtml('image/svg+xml', view.data, false)} label={nameOf(one.path)} />
        </View>
      ) : (
        <Image source={{ uri: `data:${view.mime};base64,${view.data}` }} style={styles.fill} resizeMode="cover" />
      )}
    </Pressable>
  );
}

function NoteCard({ chat, one }: { chat: string; one: Artifact }) {
  const { loaded } = useFile(chat, one.path);
  const [reading, setReading] = useState(false);
  const preview = useMemo(() => (loaded.load === Load.Shown ? previewOf(loaded.view.data) : null), [loaded]);

  if (loaded.load !== Load.Shown || preview === null) {
    return loaded.load === Load.Loading ? (
      <View style={styles.card} accessibilityLabel={`Loading ${nameOf(one.path)}`}>
        <ActivityIndicator color={color.text3} />
      </View>
    ) : null;
  }

  return (
    <>
      <Pressable style={styles.card} onPress={() => setReading(true)} accessibilityRole="button" accessibilityLabel={`Open note ${nameOf(one.path)}`}>
        <View style={styles.cardHead}>
          <FileText size={14} color={color.text2} />
          <Text style={styles.cardTitle} numberOfLines={1}>{preview.title ?? nameOf(one.path)}</Text>
        </View>
        {preview.lines.length > 0 && <Text style={styles.cardBody} numberOfLines={6}>{preview.lines.join('\n')}</Text>}
        <Text style={styles.cardFile}>{one.path}</Text>
      </Pressable>
      {reading && (
        <Sheet title={preview.title ?? nameOf(one.path)} size={SheetSize.Tall} onClose={() => setReading(false)}>
          <Markdown source={loaded.view.data} />
        </Sheet>
      )}
    </>
  );
}

function PageCard({ chat, one }: { chat: string; one: Artifact }) {
  const transport = useTransport();
  const { loaded } = useFile(chat, one.path);
  const [reading, setReading] = useState(false);

  if (loaded.load !== Load.Shown) {
    return null;
  }

  return (
    <>
      <Pressable style={styles.card} onPress={() => setReading(true)} accessibilityRole="button" accessibilityLabel={`Open page ${nameOf(one.path)}`}>
        <View style={styles.cardHead}>
          <Globe size={14} color={color.text2} />
          <Text style={styles.cardTitle} numberOfLines={1}>{nameOf(one.path)}</Text>
        </View>
        <Text style={styles.cardFile}>HTML page. Opens in a closed frame with no network.</Text>
      </Pressable>
      {reading && (
        <Sheet title={nameOf(one.path)} size={SheetSize.Tall} onClose={() => setReading(false)}>
          <View style={styles.frame}>
            <SafeFrame html={pageHtml(loaded.view.data)} label={`Page ${nameOf(one.path)}`} />
          </View>
          <Pressable style={styles.action} onPress={() => transport.showOnComputer(chat, one.path)} accessibilityRole="button">
            <Text style={styles.actionText}>Open on computer</Text>
          </Pressable>
        </Sheet>
      )}
    </>
  );
}

export function Artifacts({ text }: { text: string }) {
  const { chat, pictures } = useRow();
  const [viewing, setViewing] = useState<number | null>(null);
  const found = useMemo(() => artifactsOf(text), [text]);

  if (chat === '' || found.length === 0) {
    return null;
  }

  const shown = found.filter((one) => one.kind === ArtifactKind.Picture || one.kind === ArtifactKind.Svg);
  const extra = shown.length - THUMB_MAX;

  return (
    <View style={styles.root}>
      {shown.length > 0 && (
        <View style={styles.row} accessibilityLabel="Pictures">
          {shown.slice(0, THUMB_MAX).map((one) => (
            <Thumb key={one.path} chat={chat} one={one} open={() => setViewing(Math.max(0, pictures.findIndex((each) => each.path === one.path)))} />
          ))}
          {extra > 0 && <Text style={styles.more}>{`+${extra}`}</Text>}
        </View>
      )}
      {found.filter((one) => one.kind === ArtifactKind.Note).map((one) => <NoteCard key={one.path} chat={chat} one={one} />)}
      {found.filter((one) => one.kind === ArtifactKind.Page).map((one) => <PageCard key={one.path} chat={chat} one={one} />)}
      {viewing !== null && pictures.length > 0 && <Viewer chat={chat} pictures={pictures} start={viewing} onClose={() => setViewing(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.s2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2, alignItems: 'center' },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.artifact, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 4, backgroundColor: color.input },
  fill: { width: '100%', height: '100%' },
  missing: { color: color.text3, fontSize: font.xs, textAlign: 'center' },
  more: { color: color.text2, fontSize: font.sub, paddingHorizontal: space.s2 },
  card: { gap: space.s2, padding: space.s3, minHeight: 44, borderRadius: radius.artifact, backgroundColor: color.input },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { flex: 1, color: color.text, fontSize: font.body, fontWeight: '600' },
  cardBody: { color: color.text2, fontSize: font.md, lineHeight: 19 },
  cardFile: { color: color.text3, fontSize: font.xs },
  frame: { height: 420, borderRadius: radius.md, overflow: 'hidden' },
  action: { height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, backgroundColor: color.tile },
  actionText: { color: color.text, fontSize: font.body, fontWeight: '600' }
});
