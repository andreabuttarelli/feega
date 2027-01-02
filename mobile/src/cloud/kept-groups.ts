import { KeptStatus, type KeptChatRow, type KeptReply } from './kept-chats';
import type { KeptGroup } from './kept-list';

export type Target = { id: string; name: string };

export async function fetchGroups(
  targets: Target[],
  previous: KeptGroup[],
  load: (project: string) => Promise<KeptReply<KeptChatRow[]>>
): Promise<{ off: boolean; groups: KeptGroup[] }> {
  const replies = await Promise.all(targets.map(async (target) => ({ target, reply: await load(target.id) })));
  if (replies.some((entry) => entry.reply.status === KeptStatus.NotOffered)) {
    return { off: true, groups: [] };
  }

  const last = new Map(previous.map((group) => [group.project, group]));
  const groups: KeptGroup[] = [];
  for (const { target, reply } of replies) {
    if (reply.status === KeptStatus.Ok) {
      groups.push({ project: target.id, name: target.name, rows: reply.data });
      continue;
    }

    const saved = last.get(target.id);
    if (saved) {
      groups.push(saved);
    }
  }

  return { off: false, groups };
}
