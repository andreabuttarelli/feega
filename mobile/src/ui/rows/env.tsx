import { createContext, useContext } from 'react';
import type { Item } from '../../transport/types';
import { ChatDetail } from '../../state/detail';
import type { Artifact } from '../../state/artifacts';

export type RowEnv = {
  chat: string;
  cwd: string | undefined;
  pictures: Artifact[];
  detail: ChatDetail;
  lastKey: string;
  answer: (permissionId: string, optionId: string | null) => void;
  retry: () => void;
  openChat: (chat: string) => void;
};

export type RowProps<K extends Item['kind'] = Item['kind']> = { item: Extract<Item, { kind: K }>; rowKey: string };

const NOTHING: RowEnv = { chat: '', cwd: undefined, pictures: [], detail: ChatDetail.Conversation, lastKey: '', answer: () => undefined, retry: () => undefined, openChat: () => undefined };

export const RowContext = createContext<RowEnv>(NOTHING);

export const useRow = (): RowEnv => useContext(RowContext);
