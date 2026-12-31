import type { VisitorInfo } from '../../../../packages/share-protocol/src/frame';
import { canEdit, isGuest } from '../../../../packages/share-protocol/src/visitor';
import { ToHost } from '../../messages';
import { CLIENT_ROLE, kindAllowed } from '../content/content-role';
import { ALLOWED, refused, type Verdict } from './verdict';
import { ownerMaySay, Place, Standing, standingOf } from './standing';

export const EDIT_LOCK_MS = 60_000;

const VIEWERS_CANNOT = 'viewers cannot edit';
const GUESTS_CANNOT = 'guests cannot comment';
const HOST_ONLY = 'only the host can do that';
const NOT_SHARED = 'clients can only edit the fields their agency shared';
const VIEWERS_CANNOT_RUN = 'viewers cannot run agents';
const OWNER_RUNS = 'only the owner runs agents on this host';

type Message = { kind?: string; [key: string]: unknown };

enum Access {
  Anyone = 'anyone',
  Editors = 'editors',
  Members = 'members',
  Owner = 'owner'
}

enum Lock {
  Element = 'element',
  File = 'file'
}

const HELD_NOUN: Record<Lock, string> = { [Lock.Element]: 'element', [Lock.File]: 'file' };

type Rule = { access: Access; element?: (message: Message) => string | null; lock?: Lock };

const at = (message: Message) => (typeof message.at === 'string' ? message.at : null);
const askAt = (message: Message) => ((message.ask as { at?: unknown } | undefined)?.at as string | undefined) ?? null;
const from = (message: Message) => (typeof message.from === 'string' ? message.from : null);

const READ: Rule = { access: Access.Anyone };
const MEMBER: Rule = { access: Access.Members };
const EDIT: Rule = { access: Access.Editors };
const AGENT: Rule = { access: Access.Owner };
const onElement = (element: Rule['element']): Rule => ({ access: Access.Editors, element, lock: Lock.Element });
const onFile = (file: Rule['element']): Rule => ({ access: Access.Editors, element: file, lock: Lock.File });
const WRITES = new Set(['write', 'remove']);
const entryFile = (message: Message) => {
  const ask = message.ask as { op?: string; path?: string } | undefined;
  return ask?.path && WRITES.has(ask.op ?? '') ? ask.path : null;
};
const seoRoute = (message: Message) => (typeof message.route === 'string' ? `seo:${message.route}` : null);

const RULES: Partial<Record<string, Rule>> = {
  [ToHost.Ready]: READ,
  [ToHost.FeegoFaceGet]: READ,
  [ToHost.FeegoFaceSet]: EDIT,
  [ToHost.Active]: MEMBER,
  [ToHost.FreePages]: MEMBER,
  [ToHost.Stay]: MEMBER,
  [ToHost.Picked]: READ,
  [ToHost.Selected]: READ,
  [ToHost.Cursor]: READ,
  [ToHost.View]: READ,
  [ToHost.Wiring]: READ,
  [ToHost.Comments]: READ,
  [ToHost.CommentAdd]: MEMBER,
  [ToHost.IconSearch]: READ,
  [ToHost.IconPreviews]: READ,
  [ToHost.Routes]: READ,
  [ToHost.Components]: READ,
  [ToHost.ComponentPreviews]: READ,
  [ToHost.ComponentPreviewSave]: MEMBER,
  [ToHost.DesignRead]: READ,
  [ToHost.Classes]: READ,
  [ToHost.ReadProps]: READ,
  [ToHost.ReadVariants]: READ,
  [ToHost.ReadMotion]: READ,
  [ToHost.SetMotion]: onElement(at),
  [ToHost.Edit]: onElement(askAt),
  [ToHost.Font]: onElement(askAt),
  [ToHost.SaveVariable]: onElement(askAt),
  [ToHost.Move]: onElement(from),
  [ToHost.Structure]: onElement(at),
  [ToHost.AddImage]: onElement(at),
  [ToHost.ImageReplace]: onElement(at),
  [ToHost.IconSwap]: onElement(at),
  [ToHost.IconMarkup]: onElement(at),
  [ToHost.IconGet]: onElement(at),
  [ToHost.Link]: onElement(at),
  [ToHost.Attribute]: onElement(at),
  [ToHost.Go]: onElement(at),
  [ToHost.AiSend]: AGENT,
  [ToHost.Undo]: EDIT,
  [ToHost.AgentUndo]: EDIT,
  [ToHost.TurnUndo]: EDIT,
  [ToHost.AgentPause]: EDIT,
  [ToHost.Redo]: EDIT,
  [ToHost.Revert]: EDIT,
  [ToHost.ImageUpload]: EDIT,
  [ToHost.Content]: READ,
  [ToHost.ContentSet]: EDIT,
  [ToHost.ContentSubmit]: EDIT,
  [ToHost.ContentMake]: onElement(at),
  [ToHost.ContentProbe]: READ,
  [ToHost.TranslationsList]: READ,
  [ToHost.TranslationWrite]: EDIT,
  [ToHost.SeoRead]: READ,
  [ToHost.SeoWrite]: onFile(seoRoute),
  [ToHost.SeoUpload]: EDIT,
  [ToHost.FormMessages]: READ,
  [ToHost.FormMessageWrite]: EDIT,
  [ToHost.CollectionsList]: READ,
  [ToHost.Entry]: onFile(entryFile),
  [ToHost.Boards]: EDIT,
  [ToHost.ContentInsert]: onElement(at),
  [ToHost.ContentMedia]: onElement(at),
  [ToHost.ContentUpload]: onElement(at)
};

const AGENT_MESSAGES: ReadonlySet<string> = new Set([
  ToHost.AiSend,
  ToHost.AiStart,
  ToHost.AiAdopt,
  ToHost.AiWake,
  ToHost.AiSwitch,
  ToHost.AiOpen,
  ToHost.AiRetry,
  ToHost.AiConfig,
  ToHost.AiMode,
  ToHost.AiUpgradeSwitch,
  ToHost.DictateStart,
  ToHost.TalkStart,
  ToHost.ImportSession,
  ToHost.ImportText,
  ToHost.PlanStart
]);

export const isAgentMessage = (kind: unknown): boolean => typeof kind === 'string' && AGENT_MESSAGES.has(kind);

export type { Verdict };

export function editGate(now: () => number = Date.now) {
  const locks = new Map<string, { userId: string; name: string; until: number }>();

  function lockFor(visitor: VisitorInfo, element: string, lock: Lock): Verdict {
    const key = `${lock}:${element}`;
    const held = locks.get(key);
    if (held && held.userId !== visitor.userId && held.until > now()) {
      return refused(`${held.name} is editing this ${HELD_NOUN[lock]}`);
    }
    locks.set(key, { userId: visitor.userId, name: visitor.name, until: now() + EDIT_LOCK_MS });
    return ALLOWED;
  }

  return {
    check(visitor: VisitorInfo, message: Message, standing: Standing = standingOf(visitor, Place.Computer)): Verdict {
      if (standing === Standing.Owner && ownerMaySay(message.kind)) {
        return ALLOWED;
      }
      if (visitor.role === CLIENT_ROLE) {
        return kindAllowed(message.kind) ? ALLOWED : refused(NOT_SHARED);
      }
      const rule = message.kind !== undefined && Object.hasOwn(RULES, message.kind) ? RULES[message.kind] : undefined;
      if (!rule) {
        return { ok: false, reason: HOST_ONLY, quiet: true };
      }
      if (rule.access === Access.Anyone) {
        return ALLOWED;
      }
      if (rule.access === Access.Owner) {
        return refused(canEdit(visitor.role) ? OWNER_RUNS : VIEWERS_CANNOT_RUN);
      }
      if (rule.access === Access.Members) {
        return isGuest(visitor.userId) ? refused(GUESTS_CANNOT) : ALLOWED;
      }
      if (!canEdit(visitor.role)) {
        return refused(VIEWERS_CANNOT);
      }
      const element = rule.element?.(message);
      return element ? lockFor(visitor, element, rule.lock!) : ALLOWED;
    },
    release(userId: string) {
      [...locks].filter(([, lock]) => lock.userId === userId).forEach(([key]) => locks.delete(key));
    }
  };
}
