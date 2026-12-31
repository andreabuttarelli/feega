import { Check, ChevronDown, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { API_BASE } from '../config';
import { CLOUD_CHATS } from '../state/cloud-chats';
import { projectChoices } from '../state/project-choices';
import { canAnswer } from '../state/start-project';
import type { Thread } from '../transport/types';
import { TAP, color, radius, space, type } from '../theme';
import { Sheet } from './Sheet';
import { SheetRow } from './SheetRow';
import { useProjects } from './use-projects';

const ICON = 20;
const CARET = 14;
const NEW_PROJECT_PATH = '/app/new';
const NONE = 'Choose a project';
const READY_NOTE = 'Ready';
const OFF_NOTE = 'Computer off';

type Props = { project?: string; chats: Thread[]; onPick: (project: string) => void };

export function ProjectChip({ project, chats, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const { linked } = useApp();
  const projects = useProjects();
  const input = { chats, projects, linked, cloud: CLOUD_CHATS };
  const names = projectChoices(input);
  const choose = (name: string) => (setOpen(false), onPick(name));

  return (
    <View style={styles.row}>
      <Pressable style={styles.chip} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={project ? `Project ${project}. Change` : NONE}>
        <Text style={styles.text} numberOfLines={1}>{project || NONE}</Text>
        <ChevronDown size={CARET} color={color.text2} />
      </Pressable>
      {open ? (
        <Sheet title="Project" onClose={() => setOpen(false)}>
          {names.map((name) => (
            <SheetRow key={name} title={name} note={canAnswer(name, input) ? READY_NOTE : OFF_NOTE} lead={name === project ? <Check size={ICON} color={color.text2} /> : <View style={styles.gap} />} onPress={() => choose(name)} />
          ))}
          <SheetRow title="New project" lead={<Plus size={ICON} color={color.text2} />} onPress={() => (setOpen(false), void Linking.openURL(`${API_BASE}${NEW_PROJECT_PATH}`))} />
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingHorizontal: space.s1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.s1, minHeight: TAP, maxWidth: '100%', paddingHorizontal: space.s3, borderRadius: radius.full },
  text: { ...type.small, color: color.text2, flexShrink: 1 },
  gap: { width: ICON }
});
