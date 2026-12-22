import type { ComponentType, ReactElement } from 'react';
import { ItemKind, type Item } from '../../transport/types';
import type { RowProps } from './env';
import { AgentRow, ErrorRow, NoteRow, PermissionRow, PreviewRow, ProposalRow, UserRow } from './MessageRows';
import { ImportedRow } from './ImportedRow';
import { PeerRow } from './PeerRow';
import { PlanRow, ThoughtRow } from './ThinkingRows';
import { ToolRow } from './ToolRow';

export const ROWS: { [K in ItemKind]: (props: RowProps<K>) => ReactElement } = {
  [ItemKind.User]: UserRow,
  [ItemKind.Agent]: AgentRow,
  [ItemKind.Tool]: ToolRow,
  [ItemKind.Preview]: PreviewRow,
  [ItemKind.Proposal]: ProposalRow,
  [ItemKind.Permission]: PermissionRow,
  [ItemKind.Error]: ErrorRow,
  [ItemKind.Note]: NoteRow,
  [ItemKind.Thought]: ThoughtRow,
  [ItemKind.Plan]: PlanRow,
  [ItemKind.Peer]: PeerRow,
  [ItemKind.Imported]: ImportedRow
};

type Any = { item: Item; rowKey: string };

export function ItemRow({ item, rowKey }: Any): ReactElement {
  const Draw = ROWS[item.kind] as unknown as ComponentType<Any>;

  return <Draw item={item} rowKey={rowKey} />;
}
