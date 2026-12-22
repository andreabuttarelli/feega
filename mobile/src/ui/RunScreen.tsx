import { router } from 'expo-router';
import { ChevronDown, ChevronRight, Monitor, Layers } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DiffLine } from '../state/diff';
import { RunStatus, canDecide, totalsOf, whereOf, whyNot, worktreeName, type Run, type RunFile } from '../state/runs';
import { useTransport } from '../transport/context';
import { MONO, color, face, font, leading, radius, space } from '../theme';
import { useDeck } from './DeckProvider';
import { Sheet, SheetSize } from './Sheet';
import { useRuns } from './use-work';

const TAP = 44;
const MARK: Record<DiffLine, string> = { [DiffLine.Same]: '  ', [DiffLine.Removed]: '- ', [DiffLine.Added]: '+ ' };

const STATUS_LINE: Record<RunStatus, string> = {
  [RunStatus.Working]: 'Still working. You can decide when it finishes.',
  [RunStatus.Review]: 'Finished in its own copy. Nothing is in your project yet.',
  [RunStatus.Applying]: 'Applying the changes to your project.',
  [RunStatus.Conflict]: 'Finished, but it does not fit your project as it is now.',
  [RunStatus.Failed]: 'Stopped before it could be applied.'
};

const KIND_MARK: Record<string, string> = { added: 'new', deleted: 'deleted', modified: '' };

const message = (error: unknown): string => String((error as Error)?.message ?? error);

const signed = (added: number | null, removed: number | null): string => (added === null ? '' : `+${added} −${removed ?? 0}`);

function FileRow({ file, open, onToggle }: { file: RunFile; open: boolean; onToggle: () => void }) {
  return (
    <View style={styles.file}>
      <Pressable style={styles.fileHead} onPress={onToggle} accessibilityRole="button" accessibilityLabel={`${file.path}. ${open ? 'Hide' : 'Show'} the changes`} accessibilityState={{ expanded: open }}>
        {open ? <ChevronDown size={16} color={color.text3} /> : <ChevronRight size={16} color={color.text3} />}
        <Text style={styles.path} numberOfLines={1}>{file.path}</Text>
        <Text style={styles.count}>{[KIND_MARK[file.kind], signed(file.added, file.removed)].filter(Boolean).join(' ')}</Text>
      </Pressable>
      {open && file.rows === null && <Text style={styles.gap}>This file is private. Its text is not shown on the phone.</Text>}
      {open && file.rows !== null && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.diff}>
          <View>
            {file.rows.map((row, at) => (
              <Text key={at} style={[styles.line, row.kind === DiffLine.Added && styles.addedLine, row.kind === DiffLine.Removed && styles.removedLine]}>
                {MARK[row.kind]}{row.text}
              </Text>
            ))}
            {file.cut && <Text style={styles.gap}>Only the first lines are shown. The rest is on your computer.</Text>}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

enum Asking {
  None = 'none',
  Apply = 'apply',
  Discard = 'discard'
}

function Confirm({ run, asking, onClose }: { run: Run; asking: Exclude<Asking, Asking.None>; onClose: () => void }) {
  const transport = useTransport();
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const totals = totalsOf(run);
  const applying = asking === Asking.Apply;

  const go = () => {
    setBusy(true);
    setFailure('');
    (applying ? transport.applyRun(run.id) : transport.discardRun(run.id)).then(
      () => (onClose(), router.back()),
      (error) => (setFailure(message(error)), setBusy(false))
    );
  };

  return (
    <Sheet title={applying ? 'Apply to your project?' : 'Discard this run?'} onClose={onClose} size={SheetSize.Short}>
      <Text style={styles.body}>
        {applying
          ? `${totals.files} ${totals.files === 1 ? 'file' : 'files'} (${signed(totals.added, totals.removed)}) will be written to your project on your computer. It checks first that your project has not changed under them.`
          : 'The run, its worktree and all its changes are deleted. Your project is not touched.'}
      </Text>
      {failure !== '' && <Text style={styles.failure} accessibilityRole="alert">{failure}</Text>}
      <Pressable style={[styles.primary, busy && styles.dim]} disabled={busy} onPress={go} accessibilityRole="button" accessibilityLabel={applying ? 'Apply changes' : 'Discard run'}>
        <Text style={styles.primaryText}>{busy ? (applying ? 'Applying…' : 'Discarding…') : applying ? 'Apply changes' : 'Discard run'}</Text>
      </Pressable>
      <Pressable style={styles.secondary} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cancel">
        <Text style={styles.secondaryText}>Cancel</Text>
      </Pressable>
    </Sheet>
  );
}

export function RunScreen({ id }: { id: string }) {
  const runs = useRuns();
  const deck = useDeck();
  const run = runs.find((one) => one.id === id);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState(Asking.None);

  if (!run) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>This run is not here any more. It was applied or discarded.</Text>
      </View>
    );
  }

  const totals = totalsOf(run);
  const where = run.chat ? whereOf(run.chat, runs) : null;
  const why = whyNot(run);
  const toggle = (path: string) => setOpened((current) => (current.has(path) ? new Set([...current].filter((one) => one !== path)) : new Set([...current, path])));
  const decidable = canDecide(run);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{(run.prompt || run.summary).split('\n')[0]}</Text>
        <Text style={styles.meta}>{[run.agent, worktreeName(run.id), run.branch].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.status}>{STATUS_LINE[run.status]}</Text>
        {why && <Text style={styles.why} accessibilityRole="alert">{why}</Text>}
        {run.summary !== '' && run.prompt !== '' && <Text style={styles.prompt}>{run.summary}</Text>}

        <View style={styles.headRow}>
          <Text style={styles.section}>{`${totals.files} ${totals.files === 1 ? 'file' : 'files'}`}</Text>
          <Text style={styles.count}>{signed(totals.added, totals.removed)}</Text>
        </View>
        <View>
          {run.files.map((file, at) => (
            <View key={file.path} style={at > 0 && styles.divider}>
              <FileRow file={file} open={opened.has(file.path)} onToggle={() => toggle(file.path)} />
            </View>
          ))}
          {run.files.length === 0 && <Text style={styles.gap}>No files changed yet.</Text>}
        </View>

        <View style={styles.links}>
          <Pressable style={styles.link} onPress={() => (deck.show(run.id), router.navigate('/(tabs)/swipes'))} disabled={!decidable} accessibilityRole="button" accessibilityLabel="Review in Swipes">
            <Layers size={18} color={color.text2} />
            <Text style={styles.linkText}>Review in Swipes</Text>
            <ChevronRight size={16} color={color.text3} />
          </Pressable>
          <View style={[styles.link, styles.divider]} accessible accessibilityLabel="Show on computer. Open the Feega editor on your computer to follow this run live.">
            <Monitor size={18} color={color.text2} />
            <View style={styles.linkBody}>
              <Text style={styles.linkText}>Show on computer</Text>
              <Text style={styles.linkNote}>{where?.label ?? 'worktree'}: follow it live in the editor on your computer.</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={styles.bar}>
        <Pressable style={[styles.secondary, styles.half, !decidable && styles.dim]} disabled={!decidable} onPress={() => setAsking(Asking.Discard)} accessibilityRole="button" accessibilityLabel="Discard">
          <Text style={styles.secondaryText}>Discard</Text>
        </Pressable>
        <Pressable style={[styles.primary, styles.half, !decidable && styles.dim]} disabled={!decidable} onPress={() => setAsking(Asking.Apply)} accessibilityRole="button" accessibilityLabel="Apply">
          <Text style={styles.primaryText}>Apply changes</Text>
        </Pressable>
      </View>
      {asking !== Asking.None && <Confirm run={run} asking={asking} onClose={() => setAsking(Asking.None)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  content: { gap: space.s3, padding: space.s4, paddingBottom: space.s8 },
  title: { color: color.text, fontFamily: face.strong, fontSize: font.title, lineHeight: leading.t },
  meta: { color: color.text3, fontFamily: face.body, fontSize: font.label },
  status: { color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  why: { padding: space.s3, borderRadius: radius.lg, backgroundColor: color.statusBg, color: color.statusInk, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m },
  prompt: { color: color.text3, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.s3 },
  section: { color: color.text3, fontFamily: face.strong, fontSize: font.small, textTransform: 'uppercase', letterSpacing: 0.6 },
  count: { color: color.text3, fontFamily: MONO, fontSize: font.small },
  divider: { borderTopWidth: 1, borderTopColor: color.divider },
  file: { },
  fileHead: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP, paddingVertical: space.s2 },
  path: { flex: 1, color: color.text, fontFamily: MONO, fontSize: font.small },
  diff: { minWidth: '100%' },
  line: { color: color.text3, fontFamily: MONO, fontSize: font.small, lineHeight: leading.m, paddingHorizontal: space.s2 },
  addedLine: { color: color.text, backgroundColor: color.accentSoft },
  removedLine: { color: color.text, backgroundColor: color.statusBg },
  gap: { color: color.text3, fontFamily: face.body, fontSize: font.small, paddingVertical: space.s2 },
  links: { marginTop: space.s3, borderTopWidth: 1, borderTopColor: color.divider },
  link: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: 56, paddingVertical: space.s2 },
  linkBody: { flex: 1, gap: space.s1 },
  linkText: { flex: 1, color: color.text, fontFamily: face.body, fontSize: font.body },
  linkNote: { color: color.text3, fontFamily: face.body, fontSize: font.small, lineHeight: leading.m },
  bar: { flexDirection: 'row', gap: space.s3, padding: space.s4, borderTopWidth: 1, borderTopColor: color.divider, backgroundColor: color.panel },
  half: { flex: 1 },
  body: { color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  failure: { color: color.statusInk, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m },
  primary: { height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.primary },
  primaryText: { color: color.primaryInk, fontFamily: face.strong, fontSize: font.body },
  secondary: { height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.tile },
  secondaryText: { color: color.text, fontFamily: face.strong, fontSize: font.body },
  dim: { opacity: 0.4 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.s6, backgroundColor: color.panel },
  emptyText: { color: color.text3, fontFamily: face.body, fontSize: font.body, textAlign: 'center' }
});
