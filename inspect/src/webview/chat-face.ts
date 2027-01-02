import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { identityOf, lookForChat, type FeegoLook, type NamedChat } from '../../../packages/faces/src';

export { identityOf, nameOf } from '../../../packages/faces/src';

const OLD_LEAD_NAMES = new Set(['Feego', 'Designer']);

export const faceOfChat = (chats: NamedChat[], id: string): FeegoLook => chats.find((one) => one.id === id)?.face ?? identityOf(chats, id)?.face ?? lookForChat(id);

export const isOldLead = (def: { slug?: string | null; name?: string | null } | null | undefined): boolean => Boolean(def && def.slug === QUICK_ASK_SLUG && OLD_LEAD_NAMES.has(def.name ?? ''));

export const shownDefName = (def: { slug?: string | null; name?: string | null } | null | undefined, fallback = 'Agent'): string => (!def?.name || isOldLead(def) ? fallback : def.name);
