import { describe, expect, it } from 'vitest';
import { localEditorOf } from './source';

describe('a local editor for development', () => {
  it('is used only in a development bundle', () => {
    expect(localEditorOf('http://127.0.0.1:4311/', true)).toEqual({ url: 'http://127.0.0.1:4311/', editorOrigin: 'http://127.0.0.1:4311' });
    expect(localEditorOf('http://127.0.0.1:4311/', false)).toBeNull();
  });

  it('needs a real address', () => {
    expect(localEditorOf(undefined, true)).toBeNull();
    expect(localEditorOf('not a url', true)).toBeNull();
  });
});
