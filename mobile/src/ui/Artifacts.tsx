import { FileText, Globe, ImageOff } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ArtifactKind, artifactsOf, previewOf, type Artifact } from '../state/artifacts';
import { ShellLayout } from '../layout';
import { pageHtml, pictureHtml } from '../state/safe-html';
import { ArtifactTabShape } from '../state/view-tabs';
import { useTransport } from '../transport/context';
import { FileShape } from '../transport/types';
import { color, face, font, leading, radius, space } from '../theme';
import { useLayout } from './Centered';
import { Markdown } from './Markdown';
import { SafeFrame } from './SafeFrame';
import { Sheet, SheetSize } from './Sheet';
import { useRow } from './rows/env';
import { Load, useFile } from './use-file';
import { useViewTabs } from './ViewTabsProvider';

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
  const { mode } = useLayout();
  const { openArtifactTab } = useViewTabs();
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

  const title = preview.title ?? nameOf(one.path);
  const open = () => {
    if (mode === ShellLayout.Desktop) {
      openArtifactTab({ chat, path: one.path, title, shape: ArtifactTabShape.Note });

      return;
    }

    setReading(true);
  };

  return (
    <>
      <Pressable style={styles.card} onPress={open} accessibilityRole="button" accessibilityLabel={`Open note ${nameOf(one.path)}`}>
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
  const { mode } = useLayout();
  const { openArtifactTab } = useViewTabs();
  const { loaded } = useFile(chat, one.path);
  const [reading, setReading] = useState(false);

  if (loaded.load !== Load.Shown) {
    return null;
  }

  const open = () => {
    if (mode === ShellLayout.Desktop) {
      openArtifactTab({ chat, path: one.path, title: nameOf(one.path), shape: ArtifactTabShape.Page });

      return;
    }

    setReading(true);
  };

  return (
    <>
      <Pressable style={styles.card} onPress={open} accessibilityRole="button" accessibilityLabel={`Open page ${nameOf(one.path)}`}>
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
  const { chat, pictures, openViewer } = useRow();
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
            <Thumb key={one.path} chat={chat} one={one} open={() => openViewer(Math.max(0, pictures.findIndex((each) => each.path === one.path)))} />
          ))}
          {extra > 0 && <Text style={styles.more}>{`+${extra}`}</Text>}
        </View>
      )}
      {found.filter((one) => one.kind === ArtifactKind.Note).map((one) => <NoteCard key={one.path} chat={chat} one={one} />)}
      {found.filter((one) => one.kind === ArtifactKind.Page).map((one) => <PageCard key={one.path} chat={chat} one={one} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.s2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2, alignItems: 'center' },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.lg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: space.s1, padding: space.s1, backgroundColor: color.input },
  fill: { width: '100%', height: '100%' },
  missing: { color: color.text3, fontFamily: face.body, fontSize: font.small, textAlign: 'center' },
  more: { color: color.text2, fontFamily: face.body, fontSize: font.body, paddingHorizontal: space.s2 },
  card: { gap: space.s2, padding: space.s3, minHeight: 44, borderRadius: radius.lg, backgroundColor: color.input },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  cardTitle: { flex: 1, color: color.text, fontSize: font.body, fontFamily: face.strong },
  cardBody: { color: color.text2, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m },
  cardFile: { color: color.text3, fontFamily: face.body, fontSize: font.small },
  frame: { height: 420, borderRadius: radius.sm, overflow: 'hidden' },
  action: { height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, backgroundColor: color.tile },
  actionText: { color: color.text, fontSize: font.body, fontFamily: face.strong }
});
