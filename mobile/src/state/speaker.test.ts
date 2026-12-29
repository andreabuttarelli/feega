import { describe, expect, it } from 'vitest';
import { DEFAULT_FEEGO, assignLooks, homeLookOf } from '../../../packages/faces/src';
import type { Roster } from '../transport/types';
import { FEEGO, speakerOf } from './speaker';

const member = (slug: string, name: string) => ({ slug, name, role: '', provider: 'claude' });
const roster: Roster = { team: [member('designer', 'Designer'), member('developer', 'Developer')], providers: [{ id: 'codex', label: 'Codex', installed: true, install: '' }] };
const shown = ({ face, color, shape }: { face: string; color: string; shape: string }) => ({ face, color, shape });

describe('who speaks in a chat', () => {
  it('is the person the computer shows for that chat', () => {
    const face = { shape: 'circle', color: '#ff5100', face: 'wink' };

    expect(speakerOf({ agent: 'claude', slug: null, persona: 'Beatrice', face }, roster)).toMatchObject({ name: 'Beatrice', look: face });
  });

  it('never shows the old lead name', () => {
    expect(speakerOf({ agent: 'claude', slug: 'designer' }, roster)).toBe(FEEGO);
  });

  it('has the face the editor draws for that team agent', () => {
    const speaker = speakerOf({ agent: 'claude', slug: 'developer' }, roster);

    expect(speaker.name).toBe('Developer');
    expect(shown(speaker.look)).toEqual(assignLooks(['designer', 'developer'])[1]);
  });

  it('keeps the face the agent file declares', () => {
    const declared = { ...roster, team: [{ ...member('designer', 'Designer'), face: 'wink', color: '#ff5100' }] };

    expect(speakerOf({ agent: 'claude', slug: 'designer' }, declared).look).toMatchObject({ face: 'wink', color: '#ff5100' });
  });

  it('is Feego when the lead keeps its name', () => {
    const speaker = speakerOf({ agent: 'claude', slug: 'designer' }, { ...roster, team: [member('designer', 'Feego')] });

    expect(shown(speaker.look)).toEqual(DEFAULT_FEEGO);
  });

  it('calls a chat with no team agent Feego, never its provider', () => {
    const speaker = speakerOf({ agent: 'codex', slug: null }, roster);

    expect(speaker.name).toBe('Feego');
    expect(shown(speaker.look)).toEqual(homeLookOf('codex'));
  });
});
