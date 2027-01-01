import { Cpu, Folder } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { space } from '../theme';
import { NO_PROJECT_LABEL } from './ProjectSheet';
import { StartChip } from './StartChip';

type Props = { project?: string; fixed: boolean; model: string; onProject: () => void; onModel?: () => void };

export function StartChips({ project, fixed, model, onProject, onModel }: Props) {
  return (
    <View style={styles.row}>
      {fixed ? null : <StartChip icon={Folder} text={project || NO_PROJECT_LABEL} label={project ? `Project ${project}. Change` : `${NO_PROJECT_LABEL}. Choose one`} onPress={onProject} />}
      {model ? <StartChip icon={Cpu} text={model} label={onModel ? `${model}. Change` : model} onPress={onModel} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2, paddingHorizontal: space.gutter, paddingTop: space.s2 }
});
