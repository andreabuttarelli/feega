import { describe, expect, it } from 'vitest';
import { parseAgentReply } from './agent-reply';
import { ActionId, Place, type Candidate } from './intent';

const PROJECTS: Candidate[] = [{ key: '/w/landing', name: 'landing', place: Place.Open }];

describe('agent reply', () => {
  it('turns a valid action into a step', () => {
    const reply = parseAgentReply('{"action":"open-project","arg":"/w/landing","follow":"make it bigger"}', PROJECTS);
    expect(reply).toEqual({ kind: 'do', step: { action: ActionId.OpenProject, arg: '/w/landing', label: 'landing', follow: 'make it bigger' } });
  });

  it('refuses a project that is not in the list', () => {
    expect(parseAgentReply('{"action":"open-project","arg":"/etc"}', PROJECTS)).toBeNull();
  });

  it('refuses an action it does not know', () => {
    expect(parseAgentReply('{"action":"delete-project","arg":"/w/landing"}', PROJECTS)).toBeNull();
  });

  it('keeps a short answer', () => {
    expect(parseAgentReply('{"say":"I can open a project or start a new one."}', PROJECTS)).toEqual({ kind: 'say', text: 'I can open a project or start a new one.' });
  });

  it('refuses text that is not json', () => {
    expect(parseAgentReply('sure, opening it', PROJECTS)).toBeNull();
  });
});
