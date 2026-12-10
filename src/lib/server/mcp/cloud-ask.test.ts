import { describe, expect, it, vi } from 'vitest';
import { AskKind } from '../../../../packages/share-protocol/src/ask';
import { cloudAsker, type Line } from './cloud-ask';
import { Surface, type Question } from './ports';

const question = (over: Partial<Question['project']> = {}, kind = AskKind.Selection): Question => ({
  project: { id: 'p1', orgId: 'org1', name: 'Landing', repo: 'Acme/Landing', branch: 'main', lastEditedAt: null, lastEditedBy: null, ...over },
  caller: { userId: 'u1', orgIds: ['org1'], editOrgIds: ['org1'] },
  kind,
  place: { surface: Surface.Cloud, seenAt: '2026-12-04T12:00:00.000Z', session: null }
});

function fakeLine() {
  let handle: (payload: Record<string, unknown>) => void = () => undefined;
  const line = { ask: vi.fn(), onAnswer: (handler: typeof handle) => (handle = handler), leave: vi.fn() } satisfies Line;

  return { line, answer: (payload: Record<string, unknown>) => handle(payload) };
}

const asker = (rig: ReturnType<typeof fakeLine>, timeoutMs = 1000) => {
  const join = vi.fn(async () => rig.line);

  return { ask: cloudAsker({ join, newId: () => 'ask-1', timeoutMs }), join };
};

describe('cloudAsker', () => {
  it('asks the room of the project repo and branch and returns the page answer', async () => {
    const rig = fakeLine();
    const { ask, join } = asker(rig);

    const pending = ask(question());
    await vi.waitFor(() => expect(rig.line.ask).toHaveBeenCalled());
    rig.answer({ id: 'ask-1', text: 'src/Card.svelte:9:2', png: null });

    expect(await pending).toEqual({ text: 'src/Card.svelte:9:2', png: null });
    expect(join).toHaveBeenCalledWith({ repo: 'Acme/Landing', ref: 'main' });
    expect(rig.line.ask).toHaveBeenCalledWith({ id: 'ask-1', ask: AskKind.Selection });
    expect(rig.line.leave).toHaveBeenCalled();
  });

  it('sends the path and content of a file question into the room and returns the refusal', async () => {
    const rig = fakeLine();
    const { ask } = asker(rig);

    const pending = ask({ ...question({}, AskKind.WriteFile), args: { path: 'src/a.ts', content: 'x' } });
    await vi.waitFor(() => expect(rig.line.ask).toHaveBeenCalled());
    rig.answer({ id: 'ask-1', text: null, png: null, error: 'outside the project' });

    expect(rig.line.ask).toHaveBeenCalledWith({ id: 'ask-1', ask: AskKind.WriteFile, args: { path: 'src/a.ts', content: 'x' } });
    expect(await pending).toEqual({ text: null, png: null, error: 'outside the project' });
  });

  it('ignores an answer meant for another question', async () => {
    const rig = fakeLine();
    const { ask } = asker(rig);

    const pending = ask(question({}, AskKind.Changes));
    await vi.waitFor(() => expect(rig.line.ask).toHaveBeenCalled());
    rig.answer({ id: 'someone-else', text: 'wrong', png: null });
    rig.answer({ id: 'ask-1', text: 'right', png: null });

    expect((await pending).text).toBe('right');
  });

  it('gives up when the browser editor does not answer', async () => {
    const rig = fakeLine();

    await expect(asker(rig, 20).ask(question())).rejects.toThrow(/did not answer/);
    expect(rig.line.leave).toHaveBeenCalled();
  });

  it('leaves the room when the room cannot be joined later on', async () => {
    const rig = fakeLine();
    rig.line.ask.mockImplementation(() => {
      throw new Error('socket closed');
    });

    await expect(asker(rig).ask(question())).rejects.toThrow('socket closed');
    expect(rig.line.leave).toHaveBeenCalled();
  });

  it('refuses a project with no repo', async () => {
    await expect(asker(fakeLine()).ask(question({ repo: null }))).rejects.toThrow(/no GitHub repo/);
  });

  it('caps a screenshot above the size limit', async () => {
    const rig = fakeLine();
    const { ask } = asker(rig);

    const pending = ask(question({}, AskKind.Screenshot));
    await vi.waitFor(() => expect(rig.line.ask).toHaveBeenCalled());
    rig.answer({ id: 'ask-1', text: null, png: 'x'.repeat(1_500_001) });

    expect(await pending).toEqual({ text: null, png: null });
  });
});
