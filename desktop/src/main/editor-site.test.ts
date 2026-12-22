import { describe, expect, it } from 'vitest';
import { editorSiteUrl } from './editor-site';

describe('editorSiteUrl', () => {
  it('serves the editor from localhost so it never shares a site with the app on 127.0.0.1', () => {
    expect(editorSiteUrl('http://127.0.0.1:4100/')).toBe('http://localhost:4100/');
  });

  it('leaves a url it cannot parse alone', () => {
    expect(editorSiteUrl('not a url')).toBe('not a url');
  });
});
