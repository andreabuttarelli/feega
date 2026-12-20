import { Check, ChevronDown } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { projectNames } from '../transport/hub';
import { brand, face, radius, space } from '../theme';

const ALL_LABEL = 'all projects';

export function ProjectSwitch() {
  const { transport, project, setProject } = useApp();
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState<string[]>([]);

  useEffect(() => {
    if (!transport) {
      return;
    }

    Promise.all([transport.listThreads(), transport.proposals()]).then(([threads, proposals]) => setNames(projectNames(threads, proposals)));
  }, [transport]);

  const choose = (next: string | null) => {
    setProject(next);
    setOpen(false);
  };

  const options: (string | null)[] = [null, ...names];

  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel="Switch project" onPress={() => setOpen(true)} style={styles.trigger}>
        <Text style={styles.current} numberOfLines={1}>{project ?? ALL_LABEL}</Text>
        <ChevronDown size={18} color={brand.accent} />
      </Pressable>
      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            {options.map((option) => (
              <Pressable key={option ?? 'all'} accessibilityLabel={option ?? ALL_LABEL} onPress={() => choose(option)} style={styles.row}>
                <Text style={styles.rowText}>{option ?? ALL_LABEL}</Text>
                {option === project ? <Check size={18} color={brand.accent} /> : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 240 },
  current: { color: brand.ink, fontFamily: face.strong, fontSize: 28, lineHeight: 34, letterSpacing: -1.2, flexShrink: 1 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-start', paddingTop: 96, paddingHorizontal: space.s4 },
  sheet: { backgroundColor: brand.card, borderWidth: 1, borderColor: brand.line, borderRadius: radius.card, padding: space.s2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space.s3, borderRadius: radius.md },
  rowText: { color: brand.ink, fontFamily: face.strong, fontSize: 18, letterSpacing: -0.3 }
});
