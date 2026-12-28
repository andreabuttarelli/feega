import { router } from 'expo-router';
import { Download } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { projectNames } from '../transport/hub';
import { TAP, color, face, radius, space, type } from '../theme';
import { ImportSheet } from './ImportSheet';

type Props = { onChoose: (project: string | null) => void };

export function SearchPanel({ onChoose }: Props) {
  const { transport, project } = useApp();
  const [names, setNames] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    Promise.all([transport.listThreads(), transport.proposals()]).then(([threads, proposals]) => setNames(projectNames(threads, proposals)), () => undefined);
  }, [transport]);

  const options: (string | null)[] = [null, ...names];

  return (
    <View style={styles.panel}>
      <Text style={styles.label}>Projects</Text>
      <View style={styles.chips}>
        {options.map((option) => (
          <Pressable key={option ?? 'all'} style={[styles.chip, option === project && styles.on]} onPress={() => onChoose(option)} accessibilityRole="button" accessibilityLabel={option ?? 'All projects'} accessibilityState={{ selected: option === project }}>
            <Text style={styles.chipText}>{option ?? 'All'}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable style={styles.import} onPress={() => setImporting(true)} accessibilityRole="button" accessibilityLabel="Import conversation">
        <Download size={18} color={color.text2} />
        <Text style={styles.chipText}>Import a conversation</Text>
      </Pressable>
      {importing && <ImportSheet onClose={() => setImporting(false)} onOpen={(id) => (setImporting(false), router.push(`/thread/${id}`))} />}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { paddingHorizontal: space.gutter, paddingTop: space.s2, paddingBottom: space.s4, gap: space.s3 },
  label: { ...type.small, color: color.text3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 },
  chip: { minHeight: TAP, justifyContent: 'center', paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.card },
  on: { backgroundColor: color.tile },
  chipText: { ...type.label, fontFamily: face.body, color: color.text },
  import: { minHeight: TAP, flexDirection: 'row', alignItems: 'center', gap: space.s2 }
});
