import type { RecentRow, Scope } from './memory-log';

export type PartView = { file: string; text: string; version: string };

export type PendingRow = { id: string; scope: Scope; line: string; taint: string };

export type MemoryView = { slug: string; shared: PartView; agent: PartView; pending: PendingRow[]; recent: RecentRow[]; notice: string | null };
