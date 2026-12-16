import { describe, expect, it } from 'vitest';
import { noteLine } from './release-notes.mjs';

describe('release notes', () => {
  it('una entry diventa una riga col titolo in grassetto e le voci', () => {
    const source = `const entry = { date: '2026-12-02', title: 'Faster Cloud', items: ['Opens in half the steps', "Keeps tabs"] };`;

    expect(noteLine(source)).toBe('- **Faster Cloud**: Opens in half the steps. Keeps tabs');
  });

  it('una entry senza voci è solo il titolo', () => {
    expect(noteLine(`{ title: "Phone layout" }`)).toBe('- **Phone layout**');
  });

  it("un apostrofo dentro una voce tra doppi apici non la tronca", () => {
    const source = `{ title: 'Connected apps in MCP', items: ["Agents using Feega's MCP can use your apps"] }`;

    expect(noteLine(source)).toBe("- **Connected apps in MCP**: Agents using Feega's MCP can use your apps");
  });
});
