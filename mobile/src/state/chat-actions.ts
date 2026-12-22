export enum Step {
  None = 'none',
  Menu = 'menu',
  Rename = 'rename',
  Delete = 'delete'
}

export type Flow = { step: Step; chat: string | null };

export const begin = (): Flow => ({ step: Step.None, chat: null });

export const chosen = (chat: string, step: Step = Step.Menu): Flow => ({ step, chat });

export const back = begin;

export const deleting = (flow: Flow): string | null => (flow.step === Step.Delete ? flow.chat : null);
