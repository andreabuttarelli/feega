import { describe, expect, it } from 'vitest';
import { teamTools } from './team-tools';

const ADDRESS = 'chat:here/ab12/c-2';

const rig = (answers: Record<string, unknown>) => {
  const paths: string[] = [];
  const ask = async (path: string) => {
    paths.push(path);

    return (answers[path.split('?')[0]!] ?? {}) as Record<string, unknown>;
  };

  return { paths, tools: teamTools(ask, 'c-1') };
};

describe('the team tools of a chat in a group', () => {
  it('asks who is around as that chat', async () => {
    const { paths, tools } = rig({ '/team': { team: [], group: [] } });

    await tools.feega_team!.run({});

    expect(paths).toEqual(['/team?chat=c-1']);
  });

  it('never waits on another chat, even when told to', async () => {
    const { paths, tools } = rig({ '/team/message': { ok: true, handle: 'h', later: true } });

    const result = await tools.feega_message_agent!.run({ to: ADDRESS, message: 'hello', wait: true });

    expect(result).toMatchObject({ note: expect.stringContaining('Reply from') });
    expect(paths).toEqual(['/team/message']);
  });
});
