import { ChevronDown, Folder } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TAP, color, radius, space, type } from '../theme';
import { ProjectSheet } from './ProjectSheet';

const HEIGHT = 32;
const REACH = (TAP - HEIGHT) / 2;
const ICON = 14;
const NONE = 'Choose a project';

type Props = { project?: string; onPick: (project: string) => void };

export function ProjectChip({ project, onPick }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.row}>
      <Pressable hitSlop={REACH} style={({ pressed }) => [styles.chip, pressed && styles.pressed]} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={project ? `Project ${project}. Change` : NONE}>
        <Folder size={ICON} color={color.text2} />
        <Text style={styles.text} numberOfLines={1}>{project || NONE}</Text>
        <ChevronDown size={ICON} color={color.text2} />
      </Pressable>
      {open ? <ProjectSheet project={project} onPick={onPick} onClose={() => setOpen(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingHorizontal: space.gutter, paddingTop: space.s2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.s2, height: HEIGHT, maxWidth: '100%', paddingHorizontal: space.s3, borderRadius: radius.full, backgroundColor: color.card },
  pressed: { opacity: 0.6 },
  text: { ...type.small, color: color.text2, flexShrink: 1 }
});
