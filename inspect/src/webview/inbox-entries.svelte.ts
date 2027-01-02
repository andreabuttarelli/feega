import { bridge, desk } from './desk-state.svelte';
import { inOrder, InboxAct, type InboxItem } from './inbox-item';
import { DeskAct } from './project-menu';
import { facts, inboxAct, inboxItems } from './swipes/swipe-deck.svelte';

export type InboxEntry = InboxItem & { key: string | null; project: string };

const ANSWER_MS = 6000;
const QUIET = new Set([InboxAct.Seen, InboxAct.Later, InboxAct.Talk]);

const asked = $state<Record<string, { tries: number; late: boolean }>>({});

const fromHere = $derived(inboxItems().map((item): InboxEntry => ({ ...item, key: null, project: facts.project })));

const fromOthers = $derived((desk.state?.projects ?? []).filter((project) => !project.current).flatMap((project) => (project.inbox ?? []).map((item): InboxEntry => ({ ...item, key: project.key, project: project.name }))));

const all = $derived(inOrder([...fromHere, ...fromOthers]));

const waitingCount = $derived(all.filter((entry) => !entry.later).length);

export const entries = (): InboxEntry[] => all;

export const inboxCount = (): number => waitingCount;

export const entryId = (entry: InboxEntry): string => `${entry.key ?? ''}/${entry.id}`;

export const sending = (entry: InboxEntry): boolean => entry.busy || (asked[entryId(entry)]?.tries === entry.tries && !asked[entryId(entry)].late);

export const problemOf = (entry: InboxEntry): string | null => {
  const sent = asked[entryId(entry)];
  if (sent?.late && sent.tries === entry.tries && !entry.busy) {
    return `${entry.project} did not answer. Open the chat and try again.`;
  }

  return entry.failure;
};

function awaitAnswer(entry: InboxEntry) {
  const id = entryId(entry);
  asked[id] = { tries: entry.tries, late: false };
  const sent = asked[id];
  setTimeout(() => (sent.late = true), ANSWER_MS);
}

export function askInbox(entry: InboxEntry, act: InboxAct, text = '') {
  if (!entry.key) {
    inboxAct({ act, id: entry.id, text });
    return;
  }
  if (act === InboxAct.Talk) {
    bridge?.act(DeskAct.Switch, entry.key, entry.chat ?? '');
    return;
  }
  if (!QUIET.has(act)) {
    awaitAnswer(entry);
  }
  bridge?.act(DeskAct.Inbox, entry.key, JSON.stringify({ act, id: entry.id, text }));
}
