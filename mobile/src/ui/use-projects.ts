import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useApp } from '../app-state';
import { listProjects, type ProjectRow } from '../projects';

let known: ProjectRow[] = [];

export function useProjects(): ProjectRow[] {
  const { api } = useApp();
  const [projects, setProjects] = useState(known);

  useEffect(() => {
    const read = () => void listProjects(api()).then((rows) => ((known = rows), setProjects(rows)), () => undefined);
    read();
    const watch = AppState.addEventListener('change', (next) => next === 'active' && read());

    return () => watch.remove();
  }, [api]);

  return projects;
}
