import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ItemKind } from '../ai/transcript';
import { namedInChat } from './phone-named';

const root = '/projects/site';
const attached = '/home/ada/.feega/attachments/key/chat-1/brief.pdf';

describe('a path named in a chat', () => {
  it('finds a file the user attached to the chat', () => {
    expect(namedInChat([{ kind: ItemKind.User, text: `@${attached}\n\nlook`, context: null }], attached, root)).toBe(true);
  });

  it('finds a path a reply named, and not one of another chat', () => {
    const items = [{ kind: ItemKind.Agent, text: `Read ${join(root, 'notes.md')} first.` } as const];

    expect(namedInChat(items, 'notes.md', root)).toBe(true);
    expect(namedInChat(items, attached, root)).toBe(false);
  });
});
