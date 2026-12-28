import { PanelTop } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useApp } from '../app-state';
import { Home, listProjects, type ProjectRow } from '../projects';
import { color } from '../theme';
import { HeaderAction } from './kit/Header';
import { useOpenProject } from './use-open-project';

const ICON = 22;

export function EditorAction({ name }: { name: string }) {
  const { api } = useApp();
  const { open, sheet } = useOpenProject();
  const [item, setItem] = useState<ProjectRow | null>(null);

  useEffect(() => {
    listProjects(api()).then((rows) => setItem(rows.find((row) => row.name === name && row.where === Home.Cloud) ?? null), () => setItem(null));
  }, [api, name]);

  if (!item) {
    return null;
  }

  return (
    <>
      <HeaderAction label="Open editor" onPress={() => open(item)}>
        <PanelTop size={ICON} color={color.text} />
      </HeaderAction>
      {sheet}
    </>
  );
}
