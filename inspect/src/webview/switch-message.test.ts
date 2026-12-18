import { describe, expect, it } from 'vitest';
import { switchAgent, switchMessage } from './switch-message';

const runs = [{ id: 'r1', agent: 'Claude Code' }];
const entered = { run: 'r1', agent: 'Claude Code', label: 'r1', following: true };

describe('the switch message', () => {
  it('names the agent being followed', () => {
    expect(switchMessage('r1', runs, null)).toBe('Following Claude Code…');
  });

  it('falls back when the run is not listed', () => {
    expect(switchMessage('gone', runs, null)).toBe('Following the agent…');
  });

  it('says back when leaving an agent copy', () => {
    expect(switchMessage(null, runs, entered)).toBe('Back to your branch…');
  });

  it('says switching for a plain branch change', () => {
    expect(switchMessage(null, runs, null)).toBe('Switching…');
  });

  it('picks the avatar of the followed agent', () => {
    expect(switchAgent('r1', runs, null)).toBe('Claude Code');
  });

  it('picks the avatar of the agent being left', () => {
    expect(switchAgent(null, runs, entered)).toBe('Claude Code');
  });
});
