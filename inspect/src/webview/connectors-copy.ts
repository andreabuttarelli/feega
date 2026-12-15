import { AppCategory, type AppFilter, type AppToolkit } from '../host/apps-view';

export const CHIPS: { id: AppCategory; label: string }[] = [
  { id: AppCategory.All, label: 'All' },
  { id: AppCategory.Productivity, label: 'Productivity' },
  { id: AppCategory.Communication, label: 'Communication' },
  { id: AppCategory.Design, label: 'Design & media' },
  { id: AppCategory.Analytics, label: 'Analytics' },
  { id: AppCategory.More, label: 'More' }
];

export type Section = { title: string | null; apps: AppToolkit[] };

const RECOMMENDED = 'Recommended';
const REST = 'All apps';

export function sectionsOf(apps: AppToolkit[], { search, category }: AppFilter): Section[] {
  if (apps.length === 0) {
    return [];
  }
  if (search || category !== AppCategory.All) {
    return [{ title: null, apps }];
  }
  const recommended = apps.filter((app) => app.recommended);
  const rest = apps.filter((app) => !app.recommended);

  return [
    { title: RECOMMENDED, apps: recommended },
    { title: REST, apps: rest }
  ].filter((section) => section.apps.length > 0);
}

export const connectedLabel = (apps: AppToolkit[]): string => `${apps.filter((app) => app.connected).length} connected`;
