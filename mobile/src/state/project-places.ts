import { Home, type ProjectRow } from '../projects';
import { isAway } from '../transport/away';
import { projectChoices } from './project-choices';

export const CLOUD_PLACE = 'Cloud';
export const CLOUD_SECTION = 'Feega Cloud';
export const ANY_SECTION = 'On a computer';

export type PlaceRow = { project?: string; place: string | null; computer?: string };

export type PlaceSection = { label: string; rows: PlaceRow[] };

type Computer = { id: string; label: string; online: boolean };

type Chat = { id: string; project: string; updatedAt: number };

type Input = { chats: Chat[]; projects: ProjectRow[]; linked: Computer[]; cloud: boolean };

const FIRST_PROJECTS = 3;

export function shownOf(rows: PlaceRow[], chosen: string | undefined): PlaceRow[] {
  const projects = rows.filter((row) => row.project !== undefined);
  const first = projects.slice(0, FIRST_PROJECTS);
  if (projects.length <= FIRST_PROJECTS + 1) {
    return rows;
  }

  return rows.filter((row) => row.project === undefined || first.includes(row) || row.project === chosen);
}

type Chosen = { project?: string; computer?: string; inCloud: boolean };

export function chosenRow(sections: PlaceSection[], { project, computer, inCloud }: Chosen): PlaceRow | undefined {
  return sections
    .flatMap((section) => section.rows)
    .find((row) => row.project === project && (computer === undefined || row.computer === computer) && (project !== undefined || (row.place === CLOUD_PLACE) === inCloud));
}

const onFirst = (linked: Computer[]): Computer[] => [...linked].sort((a, b) => Number(b.online) - Number(a.online));

const holderOf = (name: string, chats: Chat[], linked: Computer[]): Computer | undefined => {
  const newer = chats.filter((chat) => chat.project === name && !isAway(chat.id)).sort((a, b) => b.updatedAt - a.updatedAt);
  for (const chat of newer) {
    const found = linked.find((one) => chat.id.startsWith(`${one.id}|`));
    if (found) {
      return found;
    }
  }

  return undefined;
};

export function placesOf({ chats, projects, linked, cloud }: Input): PlaceSection[] {
  const cloudNames = new Set(projects.filter((project) => project.where === Home.Cloud).map((project) => project.name));
  const order = projectChoices({ chats, projects, cloud: true });
  const byComputer = new Map<string, PlaceRow[]>();
  const cloudRows: PlaceRow[] = [];
  const anyRows: PlaceRow[] = [];

  linked.forEach((computer) => byComputer.set(computer.id, [{ place: computer.label, computer: computer.id }]));

  if (cloud) {
    cloudRows.push({ place: CLOUD_PLACE });
  }

  for (const name of order) {
    if (cloudNames.has(name)) {
      cloudRows.push({ project: name, place: CLOUD_PLACE });
      continue;
    }

    const holder = holderOf(name, chats, linked) ?? (linked.length === 1 ? linked[0] : undefined);
    if (holder) {
      const rows = byComputer.get(holder.id) ?? [];
      rows.push({ project: name, place: holder.label, computer: holder.id });
      byComputer.set(holder.id, rows);
      continue;
    }

    if (linked.length > 1) {
      anyRows.push({ project: name, place: null });
    }
  }

  const sections: PlaceSection[] = onFirst(linked).map((computer) => ({
    label: computer.online ? computer.label : `${computer.label}, off`,
    rows: byComputer.get(computer.id) ?? []
  }));

  cloudRows.length > 0 && sections.push({ label: CLOUD_SECTION, rows: cloudRows });
  anyRows.length > 0 && sections.push({ label: ANY_SECTION, rows: anyRows });

  return sections.filter((section) => section.rows.length > 0);
}
