import { describe, expect, it } from 'vitest';
import { FileKind, RunStatus, type RunView } from '../host/agent-runs/run-view';
import { ToHost } from '../messages';
import { deckOf, Verdict } from './review-deck';
import { runLine } from './run-card';
import { runMessage } from './run-verdict';

const run = (patch: Partial<RunView> = {}): RunView => ({ id: 'r1', chat: 'c1', agent: 'OpenCode', branch: 'feega/agent-r1', prompt: 'Bigger hero', status: RunStatus.Review, summary: 'Made the hero bigger', plan: [], files: [{ path: 'src/Hero.svelte', kind: FileKind.Modified, diff: null }], conflicts: [], note: null, pr: null, ...patch });

describe('agent runs in the review deck', () => {
  it('shows a run awaiting review as a card, with its summary and file count', () => {
    const [card] = deckOf([], {}, [run()]);

    expect(card.takes[0].proposal).toMatchObject({ id: 'r1', agent: 'OpenCode', line: 'Made the hero bigger' });
    expect(card.takes[0].shape.files).toBe(1);
  });

  it('carries the pull request of a run to its card', () => {
    const [card] = deckOf([], {}, [run({ pr: { number: 7, url: 'https://github.com/o/r/pull/7' } })]);

    expect(card.takes[0].run?.pr).toEqual({ number: 7, url: 'https://github.com/o/r/pull/7' });
  });

  it('leaves out runs still working or failed', () => {
    expect(deckOf([], {}, [run({ status: RunStatus.Working }), run({ id: 'r2', status: RunStatus.Failed })])).toEqual([]);
  });

  it('approves, rejects and enters a run from the deck verdicts', () => {
    const [{ takes: [take] }] = deckOf([], {}, [run()]);

    expect(runMessage(Verdict.Accept, take, 'c1')).toEqual({ kind: ToHost.AgentRunApprove, id: 'r1' });
    expect(runMessage(Verdict.Discard, take, 'c1')).toEqual({ kind: ToHost.AgentRunReject, id: 'r1' });
    expect(runMessage(Verdict.Edit, take, 'c1')).toEqual({ kind: ToHost.AgentRunEnter, id: 'r1' });
  });

  it('asks for another version in the run chat', () => {
    const [{ takes: [take] }] = deckOf([], {}, [run()]);

    expect(runMessage(Verdict.Redo, take, 'c1')).toMatchObject({ kind: ToHost.AiSend, chat: 'c1' });
  });

  it('keeps conflicted runs in the deck', () => {
    expect(deckOf([], {}, [run({ status: RunStatus.Conflict, conflicts: ['src/Hero.svelte'] })])).toHaveLength(1);
  });

  it('says in one line where a run stands, for the AI panel link', () => {
    expect(runLine(run())).toBe('Made the hero bigger');
    expect(runLine(run({ status: RunStatus.Working }))).toBe('OpenCode is working in its own worktree.');
    expect(runLine(run({ status: RunStatus.Conflict, conflicts: ['a.css'] }))).toBe('Conflicts in a.css.');
  });
});
