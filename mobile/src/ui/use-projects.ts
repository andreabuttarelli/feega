import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useApp } from '../app-state';
import { listProjects, type ProjectRow } from '../projects';

let known: ProjectRow[] = [];
let loaded = false;

export function useProjectList(): { projects: ProjectRow[]; ready: boolean } {
  const { api } = useApp();
  const [projects, setProjects] = useState(known);
  const [ready, setReady] = useState(loaded);

  useEffect(() => {
    const read = () => void listProjects(api()).then(
      (rows) => {
        known = rows;
        loaded = true;
        setProjects(rows);
        setReady(true);
      },
      () => setReady(true)
    );
    read();
    const watch = AppState.addEventListener('change', (next) => next === 'active' && read());

    return () => watch.remove();
  }, [api]);

  return { projects, ready };
}

export function useProjects(): ProjectRow[] {
  return useProjectList().projects;
}
