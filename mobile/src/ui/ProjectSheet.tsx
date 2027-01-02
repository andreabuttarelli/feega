import { Check, ChevronDown, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { API_BASE } from '../config';
import { CLOUD_PLACE, placesOf, shownOf, type PlaceRow } from '../state/project-places';
import { useThreads } from './use-crew';
import { color, space, type } from '../theme';
import { Sheet, SheetSize } from './Sheet';
import { SheetGroup, SheetLabel, SheetRow } from './SheetRow';
import { useProjects } from './use-projects';

const ICON = 20;
const NEW_PROJECT_PATH = '/app/new';
const OWN_NOTE = 'Your own agent, on this computer';
const OWN_OFF_NOTE = 'Your own agent, when this computer is on';
const CLOUD_NOTE = "Feega's AI, answers at once";
const NEEDS_COMPUTER = 'Connect your computer to chat without a project. In Feega Cloud, pick one.';

export const NO_PROJECT_LABEL = 'No project';

type Props = { project?: string; place?: string | null; computer?: string; cloud: boolean; onPick: (project: string | undefined, place: string | null, computer?: string) => void; onClose: () => void };

export function ProjectSheet({ project, place = null, computer, cloud, onPick, onClose }: Props) {
  const { linked } = useApp();
  const projects = useProjects();
  const chats = useThreads();
  const sections = placesOf({ chats, projects, linked, cloud });
  const [whole, setWhole] = useState<string[]>([]);

  const noteOf = (row: PlaceRow): string | undefined => {
    if (row.project !== undefined) {
      return undefined;
    }

    if (row.place === CLOUD_PLACE) {
      return CLOUD_NOTE;
    }

    return linked.some((one) => one.label === row.place && !one.online) ? OWN_OFF_NOTE : OWN_NOTE;
  };

  return (
    <Sheet title="Where" size={SheetSize.Tall} onClose={onClose}>
      {linked.length === 0 && !cloud ? <Text style={styles.note}>{NEEDS_COMPUTER}</Text> : null}
      {sections.map((section) => {
        const rows = whole.includes(section.label) ? section.rows : shownOf(section.rows, project);

        return (
          <SheetGroup key={section.label}>
            <SheetLabel text={section.label} />
            {rows.map((row) => {
              const name = row.project ?? NO_PROJECT_LABEL;
              const chosen = row.project === project && row.place === place && row.computer === computer;

              return (
                <SheetRow
                  key={`${name}|${row.place ?? ''}`}
                  title={name}
                  note={noteOf(row)}
                  lead={chosen ? <Check size={ICON} color={color.text2} /> : <View style={styles.gap} />}
                  onPress={() => (onClose(), onPick(row.project, row.place, row.computer))}
                />
              );
            })}
            {rows.length < section.rows.length ? <SheetRow title={`Show all ${section.rows.filter((row) => row.project !== undefined).length}`} lead={<ChevronDown size={ICON} color={color.text2} />} label={`Show all projects, ${section.label}`} onPress={() => setWhole((open) => [...open, section.label])} /> : null}
          </SheetGroup>
        );
      })}
      <SheetRow title="New project" lead={<Plus size={ICON} color={color.text2} />} onPress={() => (onClose(), void Linking.openURL(`${API_BASE}${NEW_PROJECT_PATH}`))} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  gap: { width: ICON },
  note: { ...type.body, color: color.text2, paddingBottom: space.s2 }
});
