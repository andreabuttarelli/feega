import { describe, expect, it } from 'vitest';
import { CHAT_VAR, PROJECTS_VAR, PROJECT_VAR, editorMcp } from './editor-mcp';

describe('the editor tools an agent chat gets', () => {
  it('tell the tools which project and which chat they serve', () => {
    const spec = editorMcp('/ext/launcher', '/work/shop', 'chat-7');

    expect(spec.env).toMatchObject({ [PROJECT_VAR]: '/work/shop', [CHAT_VAR]: 'chat-7' });
  });

  it('tell the tools every project of the workspace, the opened one first', () => {
    const spec = editorMcp('/ext/launcher', '/work/shop', 'chat-7', ['/work/shop', '/work/landing']);

    expect(JSON.parse(spec.env[PROJECTS_VAR])).toEqual(['/work/shop', '/work/landing']);
  });

  it('default to the opened project alone', () => {
    expect(JSON.parse(editorMcp('/ext/launcher', '/work/shop', 'chat-7').env[PROJECTS_VAR])).toEqual(['/work/shop']);
  });
});
