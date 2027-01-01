import { createContext, useContext } from 'react';
import type { Item } from '../../transport/types';
import { ChatDetail } from '../../state/detail';
import type { Artifact } from '../../state/artifacts';

export type RowEnv = {
  chat: string;
  cwd: string | undefined;
  who?: string;
  pictures: Artifact[];
  detail: ChatDetail;
  lastKey: string;
  answer: (permissionId: string, optionId: string | null) => void;
  retry: () => void;
  again: () => void;
  openChat: (chat: string) => void;
  steps: Record<string, number>;
  opened: ReadonlySet<string>;
  toggleSteps: (key: string) => void;
  openViewer: (start: number) => void;
};

export type RowProps<K extends Item['kind'] = Item['kind']> = { item: Extract<Item, { kind: K }>; rowKey: string };

const NOTHING: RowEnv = { chat: '', cwd: undefined, pictures: [], detail: ChatDetail.Conversation, lastKey: '', answer: () => undefined, retry: () => undefined, again: () => undefined, openChat: () => undefined, steps: {}, opened: new Set(), toggleSteps: () => undefined, openViewer: () => undefined };

export const RowContext = createContext<RowEnv>(NOTHING);

export const useRow = (): RowEnv => useContext(RowContext);
