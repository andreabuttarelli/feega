import type { ItemKind, Item } from '../ai/transcript';

export const DEFAULT_EXPIRY_MS = 30 * 60_000;

const MINUTE_MS = 60_000;
const SECOND_MS = 1000;

const counted = (count: number, unit: string): string => `${count} ${unit}${count === 1 ? '' : 's'}`;

export const waitText = (ms: number): string => (ms < MINUTE_MS ? counted(Math.round(ms / SECOND_MS), 'second') : counted(Math.round(ms / MINUTE_MS), 'minute'));

export type ApprovalRow = {
  id: string;
  chat: string;
  permission: string;
  agent: string;
  project: string;
  line: string;
  reason?: string;
  allowId: string | null;
  denyId: string | null;
  expiresAt: number;
};

type Waiting = { chat: string; agent: string; project: string; item: Extract<Item, { kind: ItemKind.Permission }>; openedAt: number; ttlMs: number };

export const approvalKey = (chat: string, permission: string): string => `${chat}:${permission}`;

export const approvalRow = ({ chat, agent, project, item, openedAt, ttlMs }: Waiting): ApprovalRow => ({
  id: approvalKey(chat, item.id),
  chat,
  permission: item.id,
  agent,
  project,
  line: item.tool.title,
  ...(item.reason && { reason: item.reason }),
  allowId: item.options.find((option) => option.allows)?.id ?? null,
  denyId: item.options.find((option) => !option.allows)?.id ?? null,
  expiresAt: openedAt + ttlMs
});
