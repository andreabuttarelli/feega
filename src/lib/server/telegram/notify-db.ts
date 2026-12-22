import type { SupabaseClient } from '@supabase/supabase-js';
import { telegramDb } from './links-db';
import type { NotifyStore } from './agent-notify';

const check = (error: { message: string } | null): void => {
  if (error) {
    throw new Error(`telegram: ${error.message}`);
  }
};

export const dbNotifyStore = (db: () => SupabaseClient = telegramDb): NotifyStore => ({
  async linkOf(orgId, userId) {
    const { data, error } = await db().from('telegram_links').select('chat_id').eq('org_id', orgId).eq('user_id', userId).maybeSingle();
    check(error);

    return data ? { chatId: (data as { chat_id: number }).chat_id } : null;
  },

  async sentSince(hostId, project, agent, sinceMs) {
    const { count, error } = await db()
      .from('telegram_agent_sends')
      .select('id', { count: 'exact', head: true })
      .eq('host_id', hostId)
      .eq('project', project)
      .eq('agent', agent)
      .gte('sent_at', new Date(sinceMs).toISOString());
    check(error);

    return count ?? 0;
  },

  async record(row) {
    check((await db().from('telegram_agent_sends').insert({ org_id: row.orgId, host_id: row.hostId, project: row.project, agent: row.agent, chars: row.chars, sent_at: new Date(row.sentAt).toISOString() })).error);
  }
});
