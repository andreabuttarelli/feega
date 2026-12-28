import { describe, expect, it } from 'vitest';
import { splitReply } from './decision-brief';
import { ProposalState, parseProposal } from './proposal';

const brief = { asks: 'Use one button on the hero?', onYes: 'The second button goes away.', consequences: 'Visitors see one action.', details: '# Why\n\n```css\na{}\n```' };
const record = { id: 'a1', agent: 'Designer', project: 'app', route: '/', line: 'One button', variant: 'v1', signal: { kind: 'manual', fingerprint: 'v1' }, state: ProposalState.Ready, at: '2026-12-28T10:00:00.000Z' };

describe('a proposal brief', () => {
  it('survives the file', () => {
    expect(parseProposal(JSON.stringify({ ...record, brief }))?.brief).toEqual(brief);
  });

  it.each([['a string'], [{ asks: 'Only a question' }], [{ ...brief, onYes: 3 }], [null]])('is dropped when malformed and the proposal stays: %j', (bad) => {
    expect(parseProposal(JSON.stringify({ ...record, brief: bad }))).toEqual(record);
  });

  it('is read from a reply whose details hold a code block', () => {
    const read = splitReply(`Removed the second button.\n\`\`\`json\n${JSON.stringify(brief)}\n\`\`\``);

    expect(read.said.trim()).toBe('Removed the second button.');
    expect(read.brief).toEqual(brief);
  });

  it('is absent when the reply holds broken JSON', () => {
    expect(splitReply('Done.\n```json\n{"asks":\n```').brief).toBeUndefined();
  });
});
