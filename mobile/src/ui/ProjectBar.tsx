import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useApp } from '../app-state';
import { listProjects, type ProjectRow } from '../projects';
import { Tap, tapOf } from '../state/project-cards';
import { space } from '../theme';
import { Button, ButtonLook } from './Button';
import { useOpenProject } from './use-open-project';

export function ProjectBar({ name }: { name: string }) {
  const { api, transport } = useApp();
  const { open, reading, sheet } = useOpenProject();
  const [item, setItem] = useState<ProjectRow | null>(null);
  const [cloud, setCloud] = useState(false);

  useEffect(() => {
    const current = api();
    listProjects(current).then((rows) => setItem(rows.find((row) => row.name === name) ?? null), () => setItem(null));
    Promise.all([transport.listThreads(), transport.proposals()]).then(([threads, proposals]) => setCloud(tapOf(name, [...threads, ...proposals]) === Tap.Cloud), () => setCloud(false));
  }, [api, transport, name]);

  if (!item || !cloud) {
    return null;
  }

  return (
    <View style={styles.bar}>
      <Button label="Open editor" look={ButtonLook.Secondary} disabled={reading !== null} onPress={() => open(item)} />
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: space.gutter, paddingTop: space.s2, paddingBottom: space.s3 }
});
