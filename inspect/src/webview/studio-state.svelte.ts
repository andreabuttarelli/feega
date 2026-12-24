import type { CollectionView } from '../../../packages/md-collections/src/types';
import type { CmsSelection } from './cms';
import type { PageEntry } from './content-pages';
import type { DataSummary } from '../host/data/data-model';
import type { PageStatus } from '../host/content/page-status';

const nothing = () => undefined;

export type StudioState = {
  present: boolean;
  editing: boolean;
  pages: PageEntry[];
  views: DataSummary[];
  sets: CollectionView[];
  dots: Record<string, PageStatus>;
  selection: CmsSelection | null;
  changes: number;
  team: boolean;
  invite: boolean;
  finishLabel: string | null;
  canFinish: boolean;
  open: (selection: CmsSelection) => void;
  openView: (id: string) => void;
  link: (url: string) => void;
  inviteClient: () => void;
  schedule: (runAt: string) => void;
  finish: () => void;
};

export const studio = $state<StudioState>({ present: false, editing: false, pages: [], views: [], sets: [], dots: {}, selection: null, changes: 0, team: false, invite: false, finishLabel: null, canFinish: false, open: nothing, openView: nothing, link: nothing, inviteClient: nothing, schedule: nothing, finish: nothing });
