import { Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '../theme';
import { Header, Lead } from '../ui/kit/Header';
import { usePageShot } from '../ui/use-page-shot';

export function QuietCover({ project, onLeave }: { project: string; onLeave: () => void }) {
  const { top } = useSafeAreaInsets();
  const shot = usePageShot(project);

  return (
    <View style={[styles.root, { paddingTop: top }]}>
      <Header title={project} lead={Lead.Back} onLead={onLeave} />
      {shot ? <Image source={{ uri: shot }} style={styles.shot} resizeMode="contain" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  shot: { flex: 1, margin: space.gutter }
});
