export type ActionRequest = { block: number; rowAction?: number; row?: number; input?: Record<string, string> };

export type ActionPreview = { token: string; id: string; block: number; label: string; target: string; payload: unknown; enabled: boolean };

export type ActionNote = { ok: boolean; message: string };
