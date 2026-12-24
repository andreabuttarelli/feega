export enum CloudAct {
  Status = 'status',
  Save = 'save',
  Pull = 'pull',
  Retry = 'retry',
  Meant = 'meant',
  Asked = 'asked',
  Copy = 'copy'
}

export type CloudDone = { ok: boolean; branch?: string; pullUrl?: string | null; pullError?: string | null; message?: string; url?: string };

export type BarAction = 'connect' | 'allow' | 'retry' | 'download' | 'meant';

type BarButton = { label: string; action: BarAction };

export type Bar = { kind: 'bar'; text: string; button: BarButton | null; extra: BarButton | null } | { kind: 'saved'; text: string; href: string | null };

export type CloudWork = { project: string; bar: Bar | null; saved: { allowUrl: string | null } | null; done: CloudDone | null };
