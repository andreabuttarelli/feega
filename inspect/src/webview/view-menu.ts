import { TabIcon } from '../host/data/view-icon';
import type { Version } from '../host/data/dashboard-store';
import { RowKind, type MenuGroup } from './menu-rows';

export type ViewMenuActions = {
  icon: string;
  versions: Version[] | null;
  onrename: () => void;
  onicon: (name: string) => void;
  onadd: () => void;
  onrevert: (version: number) => void;
  onremove: () => void;
};

const ICON_OPTIONS = Object.values(TabIcon).map((value) => ({ value, label: value }));

const clock = (at: number) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export const versionLabel = (version: Version): string => `${clock(version.at)}, ${version.cards} ${version.cards === 1 ? 'card' : 'cards'}`;

export function viewMenuGroups(actions: ViewMenuActions): MenuGroup[] {
  const kept = actions.versions ?? [];
  const versions: MenuGroup[] = [
    kept.length === 0
      ? [{ id: 'versions-none', kind: RowKind.Note, label: actions.versions === null ? 'Loading' : 'No earlier versions yet' }]
      : kept.map((version) => ({ id: `version-${version.version}`, kind: RowKind.Pick as const, label: versionLabel(version), on: false, run: () => actions.onrevert(version.version) }))
  ];

  return [
    [
      { id: 'view-rename', kind: RowKind.Action, label: 'Rename', run: actions.onrename },
      { id: 'view-icon', kind: RowKind.Many, label: 'Icon', value: actions.icon, options: ICON_OPTIONS, set: actions.onicon },
      { id: 'view-add', kind: RowKind.Action, label: 'Ask your agent to add a card', run: actions.onadd },
      { id: 'view-versions', kind: RowKind.Page, label: 'Earlier versions', groups: versions }
    ],
    [
      {
        id: 'view-delete',
        kind: RowKind.Page,
        label: 'Delete this view',
        groups: [
          [
            { id: 'view-delete-note', kind: RowKind.Note, label: 'This removes the tab and its earlier versions. The data it reads is not touched.' },
            { id: 'view-delete-go', kind: RowKind.Action, label: 'Delete', run: actions.onremove }
          ]
        ]
      }
    ]
  ];
}
