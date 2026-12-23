import { ToHost, type HostMessage } from './messages';

export const EDIT_ANSWERED = 'edit-answered';

export type Tracked = { editId?: string; resent?: boolean };

export type Receipt = { kind: typeof EDIT_ANSWERED; editId: string };

const TRACKED = new Set<ToHost>([
  ToHost.Edit,
  ToHost.EditMany,
  ToHost.DesignApply,
  ToHost.DriftLink,
  ToHost.FigmaApply,
  ToHost.PenpotApply,
  ToHost.SaveVariable,
  ToHost.Font,
  ToHost.FontReplace,
  ToHost.FontLoad,
  ToHost.Move,
  ToHost.Structure,
  ToHost.StructureMany,
  ToHost.AddImage,
  ToHost.ImageUpload,
  ToHost.ImageReplace,
  ToHost.IconSwap,
  ToHost.IconMarkup,
  ToHost.Link,
  ToHost.Attribute,
  ToHost.Retag,
  ToHost.ApplyProps,
  ToHost.SetMotion,
  ToHost.LibraryInsert,
  ToHost.ContentSet,
  ToHost.FormMessageWrite,
  ToHost.ContentInsert,
  ToHost.ContentMedia,
  ToHost.ContentUpload
]);

export const isTracked = (message: { kind: string }): boolean => TRACKED.has(message.kind as ToHost);

export const editIdOf = (message: HostMessage): string | null => (isTracked(message) ? ((message as Tracked).editId ?? null) : null);

export function untracked<Message extends HostMessage>(message: Message): Message {
  const { editId: _id, resent: _resent, ...plain } = message as Message & Tracked;

  return plain as unknown as Message;
}

export function editNameOf(message: HostMessage): string {
  const { ask, op, at } = message as { ask?: { prop?: string; value?: string; at?: string }; op?: string; at?: unknown };
  const where = ask?.at ?? (typeof at === 'string' ? at : null);

  return [ask?.prop ?? op ?? message.kind, ask?.value, where && `at ${where}`].filter(Boolean).join(' ');
}
