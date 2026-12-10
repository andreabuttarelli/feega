import { describe, expect, it } from 'vitest';
import { readyLine } from './ready-line';
import { editorUrlOf } from './mcp/editors';

const URL = 'http://127.0.0.1:4100/';

describe('the editor ready line', () => {
  it('carries the editor url that the MCP server, the desktop app and the e2e tests read', () => {
    expect(editorUrlOf(readyLine(URL))).toBe(URL);
  });
});
