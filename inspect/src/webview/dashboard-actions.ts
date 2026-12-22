import type { Cell } from '../host/data/data-model';
import type { FnOp } from '../host/data/fn-spec';

export type ActionRequest = { block: number; rowAction?: number; row?: number; input?: Record<string, string> };

export type ActionPreview = { token: string; id: string; block: number; label: string; target: string; payload: unknown; enabled: boolean; muteFn?: string };

export type ActionNote = { ok: boolean; message: string };

export type EditRequest = { block: number; op: FnOp; row?: number; changes?: Record<string, Cell> };
