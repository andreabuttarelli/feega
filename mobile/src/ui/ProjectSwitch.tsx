import { Check, ChevronDown, ChevronsUpDown } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { dash } from '../dashboard';
import { projectNames } from '../transport/hub';
import { TAP, color, face, radius, space, type } from '../theme';

export enum SwitchLook {
  Title = 'title',
  Pill = 'pill'
}

const ALL_LABEL = 'All projects';

export function ProjectSwitch({ look = SwitchLook.Title }: { look?: SwitchLook }) {
  const { transport, project, setProject } = useApp();
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState<string[]>([]);

  useEffect(() => {
    if (!transport) {
      return;
    }

    Promise.all([transport.listThreads(), transport.proposals()]).then(([threads, proposals]) => setNames(projectNames(threads, proposals)), () => undefined);
  }, [transport]);

  const choose = (next: string | null) => {
    setProject(next);
    setOpen(false);
  };

  const options: (string | null)[] = [null, ...names];

  return (
    <View>
      {look === SwitchLook.Pill ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Switch project" onPress={() => setOpen(true)} style={styles.pill}>
          <Text style={styles.pillText} numberOfLines={1}>{project ?? ALL_LABEL}</Text>
          <ChevronsUpDown size={dash.chevronSize} color={dash.ink2} />
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Switch project" onPress={() => setOpen(true)} style={styles.trigger}>
          <Text style={styles.current} numberOfLines={1}>{project ?? ALL_LABEL}</Text>
          <ChevronDown size={16} color={color.text3} />
        </Pressable>
      )}
      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            {options.map((option) => (
              <Pressable key={option ?? 'all'} accessibilityLabel={option ?? ALL_LABEL} onPress={() => choose(option)} style={styles.row}>
                <Text style={styles.rowText}>{option ?? ALL_LABEL}</Text>
                {option === project ? <Check size={18} color={color.primary} /> : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: space.s1, minHeight: TAP },
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: dash.gap, height: dash.rowHeight, paddingHorizontal: dash.rowPadX, borderRadius: dash.rowRadius },
  pillText: { color: dash.ink2, fontFamily: face.body, fontSize: dash.fontSize, letterSpacing: dash.tracking, flexShrink: 1 },
  current: { ...type.label, color: color.text2, flexShrink: 1 },
  scrim: { flex: 1, backgroundColor: color.scrim, justifyContent: 'flex-start', paddingTop: space.s12 * 2, paddingHorizontal: space.s4 },
  sheet: { backgroundColor: color.card, borderRadius: radius.lg, padding: space.s2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space.s3, borderRadius: radius.sm },
  rowText: type.body
});
