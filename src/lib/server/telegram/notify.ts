import { approvalKeyboard, approvalText, cardText, proposalKeyboard } from './cards';
import type { BotApi } from './bot-api';
import type { HostOpener } from './host-session';
import type { Link, Links } from './links';
import { Text } from './texts';

export type NotifyDeps = { api: BotApi; links: Links; hosts: HostOpener };

export type Tally = { checked: number; pushed: number; skipped: number };

const BATCH = 5;

async function notifyOne(deps: NotifyDeps, link: Link): Promise<number> {
  const { client, hostId } = await deps.hosts.open(link);

  try {
    const [chats, cards, approvals] = await Promise.all([client.chats(), client.proposals(), client.approvals().catch(() => [])]);
    const seeded = link.state.proposals !== undefined;
    const known = new Set(link.state.proposals ?? []);
    const fresh = seeded ? cards.filter((card) => !known.has(card.id)) : [];
    const running = new Set(chats.filter((chat) => chat.running).map((chat) => chat.id));
    const finished = chats.filter((chat) => !chat.running && (link.state.running ?? []).includes(chat.id));

    const knownApprovals = new Set(link.state.approvals ?? []);
    const waiting = approvals.filter((card) => !knownApprovals.has(card.id));

    for (const card of waiting) {
      await deps.api.send(link.chatId, approvalText(card), approvalKeyboard(card));
    }
    for (const card of fresh) {
      await deps.api.send(link.chatId, cardText(card), proposalKeyboard(card));
    }
    for (const chat of finished) {
      await deps.api.send(link.chatId, `${chat.title}${Text.Finished}`);
    }

    const current = (await deps.links.find(link.telegramUserId)) ?? link;

    await deps.links.patch(link.telegramUserId, { ...current.state, host: hostId, proposals: cards.map((card) => card.id), approvals: approvals.map((card) => card.id), running: [...running] });

    return waiting.length + fresh.length + finished.length;
  } finally {
    client.close();
  }
}

export async function notifyAll(deps: NotifyDeps): Promise<Tally> {
  const links = await deps.links.all();
  const tally: Tally = { checked: links.length, pushed: 0, skipped: 0 };

  for (let at = 0; at < links.length; at += BATCH) {
    const settled = await Promise.allSettled(links.slice(at, at + BATCH).map((link) => notifyOne(deps, link)));
    for (const result of settled) {
      result.status === 'fulfilled' ? (tally.pushed += result.value) : (tally.skipped += 1);
    }
  }

  return tally;
}
