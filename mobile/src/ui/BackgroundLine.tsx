import { Bot, ChevronRight, GitFork } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Kind, elapsedOf, lineOf, type Background } from '../state/background';
import { color, face, font, radius, space } from '../theme';
import { Sheet, SheetSize } from './Sheet';
import { SheetGroup } from './SheetRow';

type Props = { items: Background[]; onOpen: (chat: string) => void; onStop: (chat: string) => void };

const TICK_MS = 1000;

const KIND_LABEL: Record<Kind, string> = { [Kind.Subagent]: 'Subagent', [Kind.Delegate]: 'Delegated agent' };

export function BackgroundLine({ items, onOpen, onStop }: Props) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!open) {
      return;
    }

    const timer = setInterval(() => setNow(Date.now()), TICK_MS);

    return () => clearInterval(timer);
  }, [open]);

  if (items.length === 0) {
    return null;
  }

  return (
    <>
      <Pressable style={styles.line} onPress={() => (setNow(Date.now()), setOpen(true))} accessibilityRole="button" accessibilityLabel={`${lineOf(items)}. Show the list`}>
        <View style={styles.dot} />
        <Text style={styles.text}>{lineOf(items)}</Text>
        <ChevronRight size={16} color={color.text3} />
      </Pressable>
      {open && (
        <Sheet title={lineOf(items)} onClose={() => setOpen(false)} size={SheetSize.Short}>
          <SheetGroup>
            {items.map((item) => (
              <View key={item.id} style={styles.row}>
                <Pressable style={styles.rowBody} disabled={item.chat === null} onPress={() => item.chat && (setOpen(false), onOpen(item.chat))} accessibilityRole="button" accessibilityLabel={`${KIND_LABEL[item.kind]}: ${item.title}`}>
                  {item.kind === Kind.Subagent ? <Bot size={18} color={color.text2} /> : <GitFork size={18} color={color.text2} />}
                  <View style={styles.rowText}>
                    <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
                    <Text style={styles.status} numberOfLines={1}>{[KIND_LABEL[item.kind], item.status, elapsedOf(item.startedAt, now)].filter(Boolean).join(' · ')}</Text>
                  </View>
                </Pressable>
                {item.stoppable && item.chat && (
                  <Pressable style={styles.stop} onPress={() => onStop(item.chat!)} accessibilityRole="button" accessibilityLabel={`Stop ${item.title}`}>
                    <Text style={styles.stopText}>Stop</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </SheetGroup>
          {items.every((item) => !item.stoppable) && <Text style={styles.note}>Subagents end on their own when the agent is done with them.</Text>}
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44, marginHorizontal: space.s2, marginBottom: 6, paddingHorizontal: space.s3, borderRadius: radius.lg, backgroundColor: color.input },
  dot: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: color.primary },
  text: { flex: 1, color: color.text, fontFamily: face.body, fontSize: font.md },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingLeft: space.s4 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingVertical: space.s2 },
  rowText: { flex: 1, gap: 1 },
  title: { color: color.text, fontFamily: face.body, fontSize: font.body },
  status: { color: color.text3, fontFamily: face.body, fontSize: font.sm },
  stop: { minWidth: 64, height: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.s3 },
  stopText: { color: color.primary, fontFamily: face.strong, fontSize: font.md },
  note: { color: color.text3, fontFamily: face.body, fontSize: font.md, lineHeight: 19, paddingBottom: space.s2 }
});
