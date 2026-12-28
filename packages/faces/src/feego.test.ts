import { describe, expect, it } from 'vitest';
import { FACE_COLORS, colorOf } from './colors';
import { bornFace, DEFAULT_FEEGO, FEEGO_FACES, parseFeego, lookForChat } from './feego';

describe('the Feego of a project', () => {
  it('is the blue circle with two pill eyes until someone changes it', () => {
    expect(DEFAULT_FEEGO).toEqual({ shape: 'circle', color: '#2b5cff', face: 'classic' });
    expect(parseFeego(null)).toEqual(DEFAULT_FEEGO);
  });

  it('keeps what it knows and falls back field by field', () => {
    expect(parseFeego({ shape: 'flower', color: '#ff5100', face: 'wink' })).toEqual({ shape: 'flower', color: '#ff5100', face: 'wink' });
    expect(parseFeego({ shape: 'blob', color: '#8b5cf6', face: 'wink' })).toEqual({ ...DEFAULT_FEEGO, face: 'wink' });
    expect(parseFeego('nonsense')).toEqual(DEFAULT_FEEGO);
  });

  it('draws the fourteen faces and the classic one', () => {
    expect(Object.keys(FEEGO_FACES)).toHaveLength(15);
  });

  it('reads a colour saved by the old avatars as one of the brand ramps', () => {
    expect(colorOf('#f97316').base).toBe('#ff5100');
    expect(colorOf('#2b5cff')).toBe(FACE_COLORS[1]);
    expect(colorOf('nope').base).toBe('#2b5cff');
  });
});

describe('the face of a chat', () => {
  const ids = Array.from({ length: 60 }, (_, at) => `chat-${at}-7f3a`);

  it('is the same every time and varies between chats', () => {
    expect(lookForChat('a1b2')).toEqual(lookForChat('a1b2'));
    expect(new Set(ids.map((id) => `${lookForChat(id).shape}${lookForChat(id).color}`)).size).toBeGreaterThan(30);
  });

  it('only uses known shapes, colours and faces', () => {
    for (const look of ids.map(lookForChat)) {
      expect(parseFeego(look)).toEqual(look);
    }
  });
});

describe('the face a chat is born with', () => {
  const project = { shape: 'circle', color: DEFAULT_FEEGO.color, face: 'happy' };

  it('is the project face while no chat exists, then one of its own that a relaunch repeats', () => {
    expect(bornFace(project, 0)).toEqual(project);
    expect(bornFace(project, 2)).toEqual(bornFace(project, 2));
    expect(bornFace(project, 2)).not.toEqual(project);
  });
});
