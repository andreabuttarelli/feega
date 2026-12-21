import { ChatEventKind, HostSilent, type ApprovalCard, type Chat, type ChatEvent, type ProposalCard } from '../../../../packages/host-client/src';
import type { BotApi, Keyboard } from './bot-api';
import { HostOffline, type HostOpener, type Opened } from './host-session';
import type { Link, Links, LinkState } from './links';
import { redeemLinkToken, type TokenStore } from './link-token';
import { approvalKeyboard, approvalText, cardText } from './cards';
import { callbackData, Intent, keyOf, routeUpdate, type Routed, type Update } from './router';
import { StreamedReply } from './stream';
import { Text } from './texts';

export const DEFAULT_AGENT = 'claude';
export const STREAM_BUDGET_MS = 45_000;

export type BotDeps = { api: BotApi; links: Links; tokens: TokenStore; hosts: HostOpener; now: () => Date; budgetMs?: number };

type Context = BotDeps & { routed: Routed; link: Link | null };

type Handler = { needsLink: boolean; run: (context: Context) => Promise<unknown> };

const reply = (context: Context, text: string, keyboard?: Keyboard) => context.api.send(context.routed.chat, text, keyboard);

const linked = (context: Context): Link => context.link!;

async function withHost<T>(context: Context, work: (opened: Opened) => Promise<T>): Promise<T> {
  const opened = await context.hosts.open(linked(context));
  try {
    return await work(opened);
  } finally {
    opened.client.close();
  }
}

const remember = (context: Context, state: LinkState): Promise<void> => {
  const link = linked(context);
  link.state = { ...link.state, ...state };

  return context.links.patch(link.telegramUserId, link.state);
};

export const projectsOf = (chats: Chat[], proposals: ProposalCard[]): string[] => [...new Set([...chats.map((chat) => chat.project), ...proposals.map((proposal) => proposal.project)].filter(Boolean))].sort();

const found = <T>(items: T[], key: string, identify: (item: T) => string): T | undefined => items.find((item) => keyOf(identify(item)) === key);

async function start(context: Context): Promise<void> {
  if (context.link && !context.routed.arg) {
    await reply(context, `${Text.AlreadyLinked}\n\n${Text.Help}`);
    return;
  }

  const owner = await redeemLinkToken(context.tokens, context.routed.arg, context.now());
  if (!owner) {
    await reply(context, Text.BadToken);
    return;
  }

  await context.links.save({ ...owner, telegramUserId: context.routed.user, chatId: context.routed.chat, state: {} });
  await reply(context, Text.Linked);
}

async function disconnect(context: Context): Promise<void> {
  await context.links.remove(context.routed.user);
  await reply(context, Text.Disconnected);
}

async function projects(context: Context): Promise<void> {
  const names = await withHost(context, async ({ client }) => projectsOf(await client.chats(), await client.proposals()));
  const keyboard = names.map((name) => [{ text: name, data: callbackData(Intent.PickProject, name) }]);

  await (names.length ? reply(context, Text.PickProject, keyboard) : reply(context, Text.NoProjects));
}

async function pickProject(context: Context): Promise<void> {
  const names = await withHost(context, async ({ client }) => projectsOf(await client.chats(), await client.proposals()));
  const name = found(names, context.routed.arg, (value) => value);
  await context.api.answer(context.routed.callbackId!);
  if (!name) {
    await reply(context, Text.Gone);
    return;
  }

  await remember(context, { project: name, chat: undefined });
  await reply(context, `${Text.ProjectSet}${name}`);
}

async function agents(context: Context): Promise<void> {
  const project = linked(context).state.project;
  const chats = await withHost(context, ({ client }) => client.chats());
  const here = chats.filter((chat) => !project || chat.project === project).sort((a, b) => b.updatedAt - a.updatedAt);
  const keyboard = here.map((chat) => [{ text: `${chat.running ? '… ' : ''}${chat.title}`, data: callbackData(Intent.PickChat, chat.id) }]);

  await (here.length ? reply(context, Text.PickChat, keyboard) : reply(context, Text.NoChats));
}

async function pickChat(context: Context): Promise<void> {
  const chats = await withHost(context, ({ client }) => client.chats());
  const chat = found(chats, context.routed.arg, (value) => value.id);
  await context.api.answer(context.routed.callbackId!);
  if (!chat) {
    await reply(context, Text.Gone);
    return;
  }

  await remember(context, { chat: chat.id, project: chat.project || linked(context).state.project });
  await reply(context, `${Text.ChatSet}${chat.title}`);
}

type Outcome = { chat: string | null; finished: boolean; failed: boolean };

function listen(opened: Opened, reply: StreamedReply, expected: string | undefined, budgetMs: number): Promise<Outcome> {
  return new Promise((resolve) => {
    let chat = expected ?? null;
    const end = (finished: boolean, failed: boolean) => (stop(), clearTimeout(timer), resolve({ chat, finished, failed }));
    const timer = setTimeout(() => end(false, false), budgetMs);
    const stop = opened.client.watch((event: ChatEvent) => {
      chat ??= event.chat;
      if (event.chat !== chat) {
        return;
      }
      if (event.kind === ChatEventKind.Text) {
        reply.add(event.text ?? '');
        return;
      }

      end(true, event.kind === ChatEventKind.Failed);
    });
  });
}

async function say(context: Context): Promise<void> {
  const { state } = linked(context);
  const streamed = new StreamedReply(context.api, context.routed.chat);

  const outcome = await withHost(context, async (opened) => {
    const heard = listen(opened, streamed, state.chat, context.budgetMs ?? STREAM_BUDGET_MS);
    await opened.client.say({ text: context.routed.arg, chat: state.chat, agent: DEFAULT_AGENT, project: state.project });

    return heard;
  });

  await streamed.finish();
  const running = (state.running ?? []).filter((id) => id !== outcome.chat);
  await remember(context, { chat: outcome.chat ?? state.chat, running: outcome.finished || !outcome.chat ? running : [...running, outcome.chat] });
  if (outcome.failed) {
    await reply(context, Text.AgentFailed);
  } else if (!outcome.finished) {
    await reply(context, Text.StillWorking);
  }
}

const VERDICT: Record<string, { act: (opened: Opened, id: string) => Promise<void>; done: string }> = {
  [Intent.Apply]: { act: ({ client }, id) => client.accept(id), done: Text.Applied },
  [Intent.Skip]: { act: ({ client }, id) => client.discard(id), done: Text.Skipped }
};

async function decide(context: Context): Promise<void> {
  const verdict = VERDICT[context.routed.intent];
  const card = await withHost(context, async (opened) => {
    const match = found(await opened.client.proposals(), context.routed.arg, (value) => value.id);
    if (match) {
      await verdict.act(opened, match.id);
    }

    return match;
  });

  await context.api.answer(context.routed.callbackId!, card ? verdict.done : Text.Handled);
  if (card) {
    await context.api.edit(context.routed.chat, context.routed.messageId!, `${cardText(card)}\n\n${verdict.done}`);
  }
}

const ANSWER: Record<string, { act: (opened: Opened, card: ApprovalCard) => Promise<void>; done: string }> = {
  [Intent.Allow]: { act: ({ client }, card) => client.allow(card), done: Text.Allowed },
  [Intent.Deny]: { act: ({ client }, card) => client.deny(card), done: Text.Denied }
};

async function approvals(context: Context): Promise<void> {
  const cards = await withHost(context, ({ client }) => client.approvals());
  if (!cards.length) {
    await reply(context, Text.NoApprovals);
    return;
  }

  for (const card of cards) {
    await reply(context, approvalText(card), approvalKeyboard(card));
  }
}

async function answer(context: Context): Promise<void> {
  const verdict = ANSWER[context.routed.intent];
  const card = await withHost(context, async (opened) => {
    const match = found(await opened.client.approvals(), context.routed.arg, (value) => value.id);
    if (match) {
      await verdict.act(opened, match);
    }

    return match;
  });

  await context.api.answer(context.routed.callbackId!, card ? verdict.done : Text.Handled);
  if (card) {
    await context.api.edit(context.routed.chat, context.routed.messageId!, `${approvalText(card)}\n\n${verdict.done}`);
  }
}

const HANDLERS: Record<Intent, Handler> = {
  [Intent.Start]: { needsLink: false, run: start },
  [Intent.Help]: { needsLink: false, run: (context) => reply(context, Text.Help) },
  [Intent.Disconnect]: { needsLink: true, run: disconnect },
  [Intent.Projects]: { needsLink: true, run: projects },
  [Intent.PickProject]: { needsLink: true, run: pickProject },
  [Intent.Agents]: { needsLink: true, run: agents },
  [Intent.PickChat]: { needsLink: true, run: pickChat },
  [Intent.Say]: { needsLink: true, run: say },
  [Intent.Apply]: { needsLink: true, run: decide },
  [Intent.Skip]: { needsLink: true, run: decide },
  [Intent.Approvals]: { needsLink: true, run: approvals },
  [Intent.Allow]: { needsLink: true, run: answer },
  [Intent.Deny]: { needsLink: true, run: answer }
};

export function createBot(deps: BotDeps): (update: Update) => Promise<void> {
  return async (update) => {
    const routed = routeUpdate(update);
    if (!routed) {
      return;
    }

    const handler = HANDLERS[routed.intent];
    const link = await deps.links.find(routed.user);
    const context: Context = { ...deps, routed, link };
    try {
      if (handler.needsLink && !link) {
        await reply(context, Text.NotLinked);
        return;
      }

      await handler.run(context);
    } catch (error) {
      await reply(context, error instanceof HostOffline ? Text.Offline : error instanceof HostSilent ? Text.OldHost : Text.Failed).catch(() => undefined);
    }
  };
}
