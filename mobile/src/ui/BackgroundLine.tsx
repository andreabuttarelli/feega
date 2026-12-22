import { ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Kind, askToStop, elapsedOf, lineOf, Stop, type Working } from '../state/background';
import { color, face, font, leading, radius, space } from '../theme';
import { Sheet, SheetSize } from './Sheet';

type Props = { items: Working[]; onOpen: (item: Working) => void; onStop: (item: Working) => Promise<void> };

const TICK_MS = 1000;
const TAP = 44;

const KIND_LABEL: Record<Kind, string> = { [Kind.Subagent]: 'Subagent', [Kind.Delegate]: 'Delegated agent', [Kind.Team]: 'Team agent', [Kind.Run]: 'Worktree run' };

const message = (error: unknown): string => String((error as Error)?.message ?? error);

function Confirm({ item, onDone, onClose }: { item: Working; onDone: (item: Working) => Promise<void>; onClose: () => void }) {
  const ask = askToStop(item)!;
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);

  const go = () => {
    setBusy(true);
    onDone(item).then(onClose, (error) => (setFailure(message(error)), setBusy(false)));
  };

  return (
    <Sheet title={ask.title} onClose={onClose} size={SheetSize.Short}>
      <Text style={styles.body}>{ask.body}</Text>
      {failure !== '' && <Text style={styles.failure} accessibilityRole="alert">{failure}</Text>}
      <Pressable style={[styles.primary, busy && styles.dim]} disabled={busy} onPress={go} accessibilityRole="button" accessibilityLabel={ask.action}>
        <Text style={styles.primaryText}>{busy ? 'Stopping…' : ask.action}</Text>
      </Pressable>
      <Pressable style={styles.secondary} onPress={onClose} accessibilityRole="button" accessibilityLabel="Keep working">
        <Text style={styles.secondaryText}>Keep working</Text>
      </Pressable>
    </Sheet>
  );
}

export function BackgroundLine({ items, onOpen, onStop }: Props) {
  const [open, setOpen] = useState(false);
  const [stopping, setStopping] = useState<Working | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!open) {
      return;
    }

    const timer = setInterval(() => setNow(Date.now()), TICK_MS);

    return () => clearInterval(timer);
  }, [open]);

  useEffect(() => {
    items.length === 0 && setOpen(false);
  }, [items.length]);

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
      {open && !stopping && (
        <Sheet title={lineOf(items)} onClose={() => setOpen(false)} size={SheetSize.Tall}>
          <View>
            {items.map((item, at) => (
              <View key={item.id} style={[styles.row, at > 0 && styles.divider]}>
                <Pressable style={styles.rowBody} onPress={() => (setOpen(false), onOpen(item))} accessibilityRole="button" accessibilityLabel={`${KIND_LABEL[item.kind]}: ${item.title}`}>
                  <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
                  <Text style={styles.status} numberOfLines={1}>{[item.agent, item.status].filter(Boolean).join(' · ')}</Text>
                  <Text style={styles.place} numberOfLines={1}>{[item.place, elapsedOf(item.startedAt, now)].filter(Boolean).join(' · ')}</Text>
                </Pressable>
                {item.stop !== Stop.None && (
                  <Pressable style={styles.stop} onPress={() => setStopping(item)} accessibilityRole="button" accessibilityLabel={`Stop ${item.title}`}>
                    <Text style={styles.stopText}>Stop</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
          {items.every((item) => item.stop === Stop.None) && <Text style={styles.note}>Subagents end on their own when the agent is done with them.</Text>}
        </Sheet>
      )}
      {stopping && <Confirm item={stopping} onDone={onStop} onClose={() => setStopping(null)} />}
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP, marginBottom: space.s3, paddingHorizontal: space.s3, borderRadius: radius.lg, backgroundColor: color.input },
  dot: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: color.primary },
  text: { flex: 1, color: color.text, fontFamily: face.body, fontSize: font.label },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 72 },
  divider: { borderTopWidth: 1, borderTopColor: color.divider },
  rowBody: { flex: 1, justifyContent: 'center', gap: space.s1, minHeight: TAP, paddingVertical: space.s3 },
  title: { color: color.text, fontFamily: face.strong, fontSize: font.body },
  status: { color: color.text2, fontFamily: face.body, fontSize: font.label },
  place: { color: color.text3, fontFamily: face.body, fontSize: font.small },
  stop: { minWidth: 64, height: TAP, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.s3 },
  stopText: { color: color.primary, fontFamily: face.strong, fontSize: font.label },
  note: { color: color.text3, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m, paddingTop: space.s3, paddingBottom: space.s2 },
  body: { color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  failure: { color: color.statusInk, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m },
  primary: { height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.primary },
  primaryText: { color: color.primaryInk, fontFamily: face.strong, fontSize: font.body },
  dim: { opacity: 0.5 },
  secondary: { height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.tile },
  secondaryText: { color: color.text, fontFamily: face.strong, fontSize: font.body }
});
