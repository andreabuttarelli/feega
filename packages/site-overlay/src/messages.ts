import type { OverlayField } from './overlay';
import type { TextRole } from './page-texts';

export const CHANNEL = 'feega-site-overlay';

export enum Msg {
  Hello = 'hello',
  Ready = 'ready',
  Fields = 'fields',
  Draft = 'draft',
  Reset = 'reset',
  Rebase = 'rebase',
  Focus = 'focus',
  Pick = 'pick',
  Edit = 'edit',
  Navigate = 'navigate',
  Cookie = 'cookie'
}

export type ToPage = { channel: typeof CHANNEL } & ({ msg: Msg.Hello } | { msg: Msg.Fields; fields: OverlayField[] } | { msg: Msg.Draft; id: string; text: string } | { msg: Msg.Reset; id: string } | { msg: Msg.Rebase; id: string; text: string } | { msg: Msg.Focus; id: string } | { msg: Msg.Cookie; name: string; value: string });

export type FromPage = { channel: typeof CHANNEL } & ({ msg: Msg.Ready; route: string; texts: string[]; roles: TextRole[] } | { msg: Msg.Pick; id: string } | { msg: Msg.Edit; id: string; text: string } | { msg: Msg.Navigate; route: string });

export const isMessage = (data: unknown): data is ToPage | FromPage => typeof data === 'object' && data !== null && (data as { channel?: unknown }).channel === CHANNEL;
