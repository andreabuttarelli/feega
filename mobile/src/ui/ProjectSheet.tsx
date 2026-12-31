import { Check, Plus } from 'lucide-react-native';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { API_BASE } from '../config';
import { CLOUD_CHATS } from '../state/cloud-chats';
import { projectChoices } from '../state/project-choices';
import { canAnswer } from '../state/start-project';
import { useThreads } from './use-crew';
import { color, space, type } from '../theme';
import { Sheet } from './Sheet';
import { SheetRow } from './SheetRow';
import { useProjects } from './use-projects';

const ICON = 20;
const NEW_PROJECT_PATH = '/app/new';
const READY_NOTE = 'Ready';
const OFF_NOTE = 'Computer off';
const NEEDS_COMPUTER = 'Connect your computer to chat without a project. In Feega Cloud, pick one.';

export const NO_PROJECT_LABEL = 'No project';

export enum Free {
  Offered = 'offered',
  InCloud = 'in-cloud',
  NeedsComputer = 'needs-computer'
}

const FREE_LINES: Record<Exclude<Free, Free.NeedsComputer>, string> = {
  [Free.Offered]: 'Just chat. It can look in your projects if you say yes',
  [Free.InCloud]: 'Just chat, in Feega Cloud'
};

type Props = { project?: string; free: Free; onPick: (project: string | undefined) => void; onClose: () => void };

export function ProjectSheet({ project, free, onPick, onClose }: Props) {
  const { linked } = useApp();
  const projects = useProjects();
  const input = { chats: useThreads(), projects, linked, cloud: CLOUD_CHATS };

  return (
    <Sheet title="Project" onClose={onClose}>
      {free !== Free.NeedsComputer ? (
        <SheetRow title={NO_PROJECT_LABEL} note={FREE_LINES[free]} lead={project ? <View style={styles.gap} /> : <Check size={ICON} color={color.text2} />} onPress={() => (onClose(), onPick(undefined))} />
      ) : (
        <Text style={styles.note}>{NEEDS_COMPUTER}</Text>
      )}
      {projectChoices(input).map((name) => (
        <SheetRow key={name} title={name} note={canAnswer(name, input) ? READY_NOTE : OFF_NOTE} lead={name === project ? <Check size={ICON} color={color.text2} /> : <View style={styles.gap} />} onPress={() => (onClose(), onPick(name))} />
      ))}
      <SheetRow title="New project" lead={<Plus size={ICON} color={color.text2} />} onPress={() => (onClose(), void Linking.openURL(`${API_BASE}${NEW_PROJECT_PATH}`))} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  gap: { width: ICON },
  note: { ...type.body, color: color.text2, paddingBottom: space.s2 }
});
