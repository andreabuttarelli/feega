import { bridge, desk } from './desk-state.svelte';
import { farRowId } from './far-chat';
import { inOrder, InboxAct, type InboxItem } from './inbox-item';
import { DeskAct } from './project-menu';
import { facts, inboxAct, inboxItems } from './swipes/swipe-deck.svelte';

type Away = { id: string; name: string; online: boolean; answered: boolean };

export type InboxEntry = InboxItem & { key: string | null; project: string; away?: Away };

const ANSWER_MS = 6000;
const QUIET = new Set([InboxAct.Seen, InboxAct.Later, InboxAct.Talk]);

const openedAway = new Set<string>();

const asked = $state<Record<string, { tries: number; late: boolean }>>({});

const fromHere = $derived(inboxItems().map((item): InboxEntry => ({ ...item, key: null, project: facts.project })));

const fromOthers = $derived((desk.state?.projects ?? []).filter((project) => !project.current).flatMap((project) => (project.inbox ?? []).map((item): InboxEntry => ({ ...item, key: project.key, project: project.name }))));

const fromAway = $derived(
  (desk.state?.awayInbox ?? []).flatMap(({ computer, name, online, projects, queued }) =>
    projects.flatMap((project) =>
      project.inbox.map((item): InboxEntry => {
        const answered = queued.some((one) => one.project === project.key && one.id === item.id && !QUIET.has(one.act));

        return { ...item, key: project.key, project: project.name, away: { id: computer, name, online, answered } };
      })
    )
  )
);

const all = $derived(inOrder([...fromHere, ...fromOthers, ...fromAway]));

const unsent = $derived((desk.state?.awayInbox ?? []).filter((one) => one.unsent > 0));

const waitingCount = $derived(all.filter((entry) => !entry.later && !entry.away?.answered).length + unsent.reduce((sum, one) => sum + one.unsent, 0));

export const entries = (): InboxEntry[] => all;

export const unsentNotes = (): string[] => unsent.map((one) => `${one.unsent} more ${one.unsent === 1 ? 'request' : 'requests'} on ${one.name}. Open Feega there to see ${one.unsent === 1 ? 'it' : 'them'}.`);

export const inboxCount = (): number => waitingCount;

export const entryId = (entry: InboxEntry): string => `${entry.away?.id ?? ''}/${entry.key ?? ''}/${entry.id}`;

export const fromOf = (entry: InboxEntry): string => [entry.agent, entry.project, entry.away?.name].filter(Boolean).join(' · ');

export const heldNote = (entry: InboxEntry): string | null => (entry.away?.answered && !entry.away.online ? `Your answer goes out when ${entry.away.name} is back.` : null);

export const farChatOf = (entry: InboxEntry): string | null => {
  const row = entry.chat ? desk.state?.chats.find((one) => one.computer?.id === entry.away?.id && one.chat === entry.chat) : undefined;

  return row?.computer ? farRowId(row) : null;
};

export const sending = (entry: InboxEntry): boolean => entry.busy || Boolean(entry.away?.answered) || (asked[entryId(entry)]?.tries === entry.tries && !asked[entryId(entry)].late);

export const problemOf = (entry: InboxEntry): string | null => {
  const sent = asked[entryId(entry)];
  if (sent?.late && !entry.away?.answered && sent.tries === entry.tries && !entry.busy) {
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

function askAway(entry: InboxEntry, computer: string, act: InboxAct, text: string) {
  const id = entryId(entry);
  if (act === InboxAct.Seen && openedAway.has(id)) {
    return;
  }
  if (act === InboxAct.Seen) {
    openedAway.add(id);
  }
  if (!QUIET.has(act)) {
    awaitAnswer(entry);
  }
  bridge?.act(DeskAct.AwayInbox, computer, JSON.stringify({ project: entry.key, ask: { act, id: entry.id, text } }));
}

export function askInbox(entry: InboxEntry, act: InboxAct, text = '') {
  if (!entry.key) {
    inboxAct({ act, id: entry.id, text });
    return;
  }
  if (entry.away) {
    askAway(entry, entry.away.id, act, text);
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
