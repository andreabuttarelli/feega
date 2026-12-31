import { Check, Plus } from 'lucide-react-native';
import { Linking, StyleSheet, View } from 'react-native';
import { useApp } from '../app-state';
import { API_BASE } from '../config';
import { CLOUD_CHATS } from '../state/cloud-chats';
import { projectChoices } from '../state/project-choices';
import { canAnswer } from '../state/start-project';
import { useThreads } from './use-crew';
import { color } from '../theme';
import { Sheet } from './Sheet';
import { SheetRow } from './SheetRow';
import { useProjects } from './use-projects';

const ICON = 20;
const NEW_PROJECT_PATH = '/app/new';
const READY_NOTE = 'Ready';
const OFF_NOTE = 'Computer off';

type Props = { project?: string; onPick: (project: string) => void; onClose: () => void };

export function ProjectSheet({ project, onPick, onClose }: Props) {
  const { linked } = useApp();
  const projects = useProjects();
  const input = { chats: useThreads(), projects, linked, cloud: CLOUD_CHATS };

  return (
    <Sheet title="Project" onClose={onClose}>
      {projectChoices(input).map((name) => (
        <SheetRow key={name} title={name} note={canAnswer(name, input) ? READY_NOTE : OFF_NOTE} lead={name === project ? <Check size={ICON} color={color.text2} /> : <View style={styles.gap} />} onPress={() => (onClose(), onPick(name))} />
      ))}
      <SheetRow title="New project" lead={<Plus size={ICON} color={color.text2} />} onPress={() => (onClose(), void Linking.openURL(`${API_BASE}${NEW_PROJECT_PATH}`))} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  gap: { width: ICON }
});
