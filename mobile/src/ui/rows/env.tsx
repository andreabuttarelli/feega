import { createContext, useContext } from 'react';
import type { Item } from '../../transport/types';
import { ChatDetail } from '../../state/detail';

export type RowEnv = {
  detail: ChatDetail;
  lastKey: string;
  answer: (permissionId: string, optionId: string | null) => void;
  retry: () => void;
  openChat: (chat: string) => void;
};

export type RowProps<K extends Item['kind'] = Item['kind']> = { item: Extract<Item, { kind: K }>; rowKey: string };

const NOTHING: RowEnv = { detail: ChatDetail.Conversation, lastKey: '', answer: () => undefined, retry: () => undefined, openChat: () => undefined };

export const RowContext = createContext<RowEnv>(NOTHING);

export const useRow = (): RowEnv => useContext(RowContext);
