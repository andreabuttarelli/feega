import { Check, Copy } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BlockKind, InlineKind, parseMarkdown, type Block, type Inline } from '../markdown';
import { chipOf, fileInProject, type Chip, type FileAt } from '../state/links';
import { CodeLook, chipTextOf, codeLookOf } from '../state/inline-code';
import { sameBlock } from '../state/stream';
import { ShellLayout } from '../layout';
import { useLayout } from './Centered';
import { FileSheet } from './FileSheet';
import { useRow } from './rows/env';
import { Sheet } from './Sheet';
import { useViewTabs } from './ViewTabsProvider';
import { MONO, color, face, font, leading, radius, space } from '../theme';

type Open = (what: Chip | FileAt) => void;

const COPIED_MS = 1500;

function CopyCode({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const copy = async () => {
    await Clipboard.setStringAsync(text);
    setCopied(true);
    timer.current && clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  return (
    <Pressable style={styles.copy} onPress={copy} accessibilityRole="button" accessibilityLabel={copied ? 'Copied' : 'Copy code'}>
      {copied ? <Check size={14} color={color.accent} /> : <Copy size={14} color={color.text2} />}
      <Text style={styles.copyText}>{copied ? 'Copied' : 'Copy'}</Text>
    </Pressable>
  );
}

const isChip = (what: Chip | FileAt): what is Chip => 'kind' in what;

const rangeOf = (at: FileAt): string => (at.line === null ? '' : `:${at.line}${at.endLine === null ? '' : `-${at.endLine}`}`);

const nameOf = (path: string): string => path.split('/').at(-1) ?? path;

const chipStyle = (label: string) => (codeLookOf(label) === CodeLook.Filled ? styles.chip : styles.chipPlain);

function Inlines({ inlines, open }: { inlines: Inline[]; open: Open }) {
  const { cwd } = useRow();

  return (
    <>
      {inlines.map((part, index) => {
        switch (part.kind) {
          case InlineKind.Code: {
            const file = fileInProject(cwd, part.text);

            return file ? (
              <Text key={index} style={chipStyle(`${nameOf(file.path)}${rangeOf(file)}`)} accessibilityRole="button" onPress={() => open(file)}>{chipTextOf(`${nameOf(file.path)}${rangeOf(file)}`)}</Text>
            ) : (
              <Text key={index} style={codeLookOf(part.text) === CodeLook.Filled ? styles.code : styles.codePlain}>{part.text}</Text>
            );
          }
          case InlineKind.Bold:
            return <Text key={index} style={styles.bold}>{part.text}</Text>;
          case InlineKind.Italic:
            return <Text key={index} style={styles.italic}>{part.text}</Text>;
          case InlineKind.Link: {
            const chip = chipOf(part.text, part.url);

            return chip ? (
              <Text key={index} style={chipStyle(part.text)} accessibilityRole="button" onPress={() => open(chip)}>{chipTextOf(part.text)}</Text>
            ) : (
              <Text key={index} style={styles.link} accessibilityRole="link" onPress={() => Linking.openURL(part.url)}>{part.text}</Text>
            );
          }
          default:
            return <Text key={index}>{part.text}</Text>;
        }
      })}
    </>
  );
}

function Blocks({ block, open }: { block: Block; open: Open }) {
  switch (block.kind) {
    case BlockKind.Heading:
      return <Text style={styles.heading}><Inlines inlines={block.inlines} open={open} /></Text>;
    case BlockKind.Paragraph:
      return <Text style={styles.body}><Inlines inlines={block.inlines} open={open} /></Text>;
    case BlockKind.List:
      return (
        <View style={styles.list}>
          {block.items.map((item, index) => (
            <View key={index} style={styles.item}>
              <Text style={styles.body}>{block.ordered ? `${index + 1}.` : '•'}</Text>
              <Text style={[styles.body, styles.itemText]}><Inlines inlines={item} open={open} /></Text>
            </View>
          ))}
        </View>
      );
    case BlockKind.Quote:
      return (
        <View style={styles.quote}>
          <Text style={styles.quoteText}><Inlines inlines={block.inlines} open={open} /></Text>
        </View>
      );
    case BlockKind.Rule:
      return <View style={styles.rule} accessibilityRole="none" />;
    case BlockKind.Code:
      return (
        <View style={styles.codeWrap}>
          <View style={styles.codeHead}>
            <Text style={styles.codeLang}>{block.language || 'code'}</Text>
            <CopyCode text={block.text} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.block}>
            <Text style={styles.blockText} selectable>{block.text}</Text>
          </ScrollView>
        </View>
      );
    case BlockKind.Table:
      return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.table}>
            {[block.head, ...block.rows].map((row, rowIndex) => (
              <View key={rowIndex} style={[styles.tr, rowIndex === 0 && styles.th]}>
                {row.map((cell, cellIndex) => (
                  <Text key={cellIndex} style={[styles.td, rowIndex === 0 && styles.bold]}><Inlines inlines={cell} open={open} /></Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      );
  }
}

const BlockView = memo(Blocks, (a, b) => sameBlock(a.block, b.block));

export function Markdown({ source }: { source: string }) {
  const { mode } = useLayout();
  const { chat } = useRow();
  const { openFileTab } = useViewTabs();
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  const [shown, setShown] = useState<Chip | FileAt | null>(null);
  const open = useCallback<Open>(
    (what) => {
      if (!isChip(what) && mode === ShellLayout.Desktop && chat) {
        openFileTab({ chat, path: what.path, line: what.line ?? 1 });

        return;
      }

      setShown(what);
    },
    [mode, chat, openFileTab]
  );

  return (
    <View style={styles.root}>
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} open={open} />
      ))}
      {shown && isChip(shown) && (
        <Sheet title={shown.label} onClose={() => setShown(null)}>
          <Text style={styles.sheetText}>This {shown.kind} opens in the editor on your computer. The phone cannot show it yet.</Text>
        </Sheet>
      )}
      {shown && !isChip(shown) && <FileSheet at={shown} onClose={() => setShown(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.s2 },
  body: { color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: leading.t },
  heading: { color: color.text, fontSize: font.body + 2, lineHeight: leading.t, fontFamily: face.strong },
  bold: { fontFamily: face.strong },
  italic: { fontStyle: 'italic' },
  link: { color: color.accent, textDecorationLine: 'underline' },
  code: { fontFamily: MONO, fontSize: font.label, backgroundColor: color.tile },
  codePlain: { fontFamily: MONO, fontSize: font.label },
  list: { gap: space.s1 },
  item: { flexDirection: 'row', gap: space.s2 },
  itemText: { flex: 1 },
  quote: { paddingLeft: space.s3 },
  quoteText: { color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.t },
  rule: { height: 1, backgroundColor: color.divider, marginVertical: space.s2 },
  codeWrap: { overflow: 'hidden', borderRadius: radius.sm, backgroundColor: color.input },
  codeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.s3, borderBottomWidth: 1, borderBottomColor: color.divider },
  codeLang: { color: color.text3, fontFamily: MONO, fontSize: font.small },
  copy: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44, paddingHorizontal: space.s3 },
  copyText: { color: color.text2, fontFamily: face.body, fontSize: font.small },
  block: { padding: space.s3 },
  chip: { fontFamily: MONO, fontSize: font.label, color: color.accent, backgroundColor: color.accentSoft },
  chipPlain: { fontFamily: MONO, fontSize: font.label, color: color.accent },
  sheetText: { color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  sheetPath: { color: color.text, fontFamily: MONO, fontSize: font.label },
  sheetButton: { height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, backgroundColor: color.tile },
  sheetButtonText: { color: color.text, fontSize: font.body, fontFamily: face.strong },
  blockText: { color: color.text, fontFamily: MONO, fontSize: font.label, lineHeight: leading.m },
  table: { borderWidth: 1, borderColor: color.divider, borderRadius: radius.sm },
  tr: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: color.divider },
  th: { borderTopWidth: 0, backgroundColor: color.input },
  td: { minWidth: 90, padding: space.s2, color: color.text, fontFamily: face.body, fontSize: font.label }
});
