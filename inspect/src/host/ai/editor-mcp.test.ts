import { afterEach, describe, expect, it } from 'vitest';
import { editorMcp } from './editor-mcp';
import { FEEGA_HOME_ENV } from '../feega-home';

const saved = process.env[FEEGA_HOME_ENV];

afterEach(() => {
  saved === undefined ? delete process.env[FEEGA_HOME_ENV] : (process.env[FEEGA_HOME_ENV] = saved);
});

describe('the editor tools an agent starts', () => {
  it('look for the editor where this editor registered itself', () => {
    process.env[FEEGA_HOME_ENV] = '/somewhere/else';

    expect(editorMcp('/launcher', '/project', 'chat-1').env?.[FEEGA_HOME_ENV]).toBe('/somewhere/else');
  });

  it('add nothing when the home is the default one', () => {
    delete process.env[FEEGA_HOME_ENV];

    expect(editorMcp('/launcher', '/project', 'chat-1').env).not.toHaveProperty(FEEGA_HOME_ENV);
  });
});
