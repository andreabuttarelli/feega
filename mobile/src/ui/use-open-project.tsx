import { useState, type ReactNode } from 'react';
import { useApp } from '../app-state';
import { decide, type PhoneApp } from '../cloud/apps';
import { lastAppOf, rememberApp } from '../cloud/last-app';
import { afterList, afterSheet, type PickPorts } from '../cloud/pick';
import { tapProject } from '../cloud/tap';
import { useEnterEditor } from '../editor/use-enter-editor';
import { persisted } from '../persisted';
import type { ProjectRow } from '../projects';
import { AppSheet } from './AppSheet';

type Asking = { item: ProjectRow; apps: PhoneApp[]; last: string | null };

export function useOpenProject(): { open: (item: ProjectRow) => void; reading: string | null; sheet: ReactNode } {
  const { api } = useApp();
  const enterEditor = useEnterEditor();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [reading, setReading] = useState<string | null>(null);

  const portsOf = (item: ProjectRow): PickPorts => ({
    enter: (app) => {
      tapProject(item.id, app);
      enterEditor({ name: item.name, project: item.id });
    },
    ask: (apps, last) => setAsking({ item, apps, last })
  });

  const choose = async (item: ProjectRow) => {
    const current = api();
    if (reading) {
      return;
    }

    if (!current) {
      portsOf(item).enter();

      return;
    }

    setReading(item.id);
    const decided = await decide(current, item.id, await lastAppOf(persisted, item.id));
    setReading(null);
    afterList(decided, portsOf(item));
  };

  const closeSheet = (app: string | null) => {
    const item = asking?.item;
    setAsking(null);
    if (!item) {
      return;
    }

    if (app !== null) {
      void rememberApp(persisted, item.id, app);
    }
    afterSheet(app, portsOf(item));
  };

  const sheet = asking ? <AppSheet apps={asking.apps} last={asking.last} onPick={closeSheet} onClose={() => closeSheet(null)} /> : null;

  return { open: (item) => void choose(item), reading, sheet };
}
