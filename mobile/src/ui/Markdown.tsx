import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BlockKind, InlineKind, parseMarkdown, type Block, type Inline } from '../markdown';
import { color, font, MONO, radius, space } from '../theme';

function Inlines({ inlines }: { inlines: Inline[] }) {
  return (
    <>
      {inlines.map((part, index) => {
        switch (part.kind) {
          case InlineKind.Code:
            return <Text key={index} style={styles.code}>{part.text}</Text>;
          case InlineKind.Bold:
            return <Text key={index} style={styles.bold}>{part.text}</Text>;
          case InlineKind.Italic:
            return <Text key={index} style={styles.italic}>{part.text}</Text>;
          case InlineKind.Link:
            return <Text key={index} style={styles.link} accessibilityRole="link" onPress={() => Linking.openURL(part.url)}>{part.text}</Text>;
          default:
            return <Text key={index}>{part.text}</Text>;
        }
      })}
    </>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case BlockKind.Heading:
      return <Text style={styles.heading}><Inlines inlines={block.inlines} /></Text>;
    case BlockKind.Paragraph:
      return <Text style={styles.body}><Inlines inlines={block.inlines} /></Text>;
    case BlockKind.List:
      return (
        <View style={styles.list}>
          {block.items.map((item, index) => (
            <View key={index} style={styles.item}>
              <Text style={styles.body}>{block.ordered ? `${index + 1}.` : '•'}</Text>
              <Text style={[styles.body, styles.itemText]}><Inlines inlines={item} /></Text>
            </View>
          ))}
        </View>
      );
    case BlockKind.Code:
      return (
        <ScrollView horizontal style={styles.block} showsHorizontalScrollIndicator={false}>
          <Text style={styles.blockText}>{block.text}</Text>
        </ScrollView>
      );
    case BlockKind.Table:
      return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.table}>
            {[block.head, ...block.rows].map((row, rowIndex) => (
              <View key={rowIndex} style={[styles.tr, rowIndex === 0 && styles.th]}>
                {row.map((cell, cellIndex) => (
                  <Text key={cellIndex} style={[styles.td, rowIndex === 0 && styles.bold]}><Inlines inlines={cell} /></Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      );
  }
}

export function Markdown({ source }: { source: string }) {
  return (
    <View style={styles.root}>
      {parseMarkdown(source).map((block, index) => (
        <BlockView key={index} block={block} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.s2 },
  body: { color: color.text, fontSize: font.body, lineHeight: 24 },
  heading: { color: color.text, fontSize: font.sub + 2, lineHeight: 24, fontWeight: '600' },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  link: { color: color.accent, textDecorationLine: 'underline' },
  code: { fontFamily: MONO, fontSize: font.md, backgroundColor: color.tile },
  list: { gap: 4 },
  item: { flexDirection: 'row', gap: space.s2 },
  itemText: { flex: 1 },
  block: { padding: space.s3, borderRadius: radius.md, backgroundColor: color.input },
  blockText: { color: color.text, fontFamily: MONO, fontSize: font.md, lineHeight: 19 },
  table: { borderWidth: 1, borderColor: color.divider, borderRadius: radius.md },
  tr: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: color.divider },
  th: { borderTopWidth: 0, backgroundColor: color.input },
  td: { minWidth: 90, padding: space.s2, color: color.text, fontSize: font.md }
});
