import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { designBrief } from './design-brief';

const CSS = `:root { --brand: #ff6a1a; --ink: #111111; --radius-card: 12px; --font-sans: 'Inter', sans-serif; }
.dark { --ink: #f5f5f5; }
body { font-family: var(--font-sans); color: var(--ink); }
h1 { font-size: 3rem; color: var(--brand); }
.card { padding: 24px; border-radius: var(--radius-card); box-shadow: 0 2px 8px rgba(0,0,0,.2); background: #fafafa; }
@media (min-width: 768px) { .card { padding: 32px; } }
`;

function project(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'brief-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }

  return root;
}

describe('designBrief', () => {
  it('lists the colour tokens with their dark values and where they are used', async () => {
    const brief = await designBrief(project({ 'package.json': '{}', 'src/app.css': CSS }));

    expect(brief.colours).toEqual(expect.arrayContaining([{ token: '--ink', value: '#111111', modes: { Light: '#111111', Dark: '#f5f5f5' }, uses: 1 }, { token: '--brand', value: '#ff6a1a', modes: { Light: '#ff6a1a' }, uses: 1 }, { value: '#fafafa', uses: 1 }]));
  });

  it('lists fonts, radii, spacing and shadows in use', async () => {
    const brief = await designBrief(project({ 'package.json': '{}', 'src/app.css': CSS }));

    expect(brief.fonts.map((f) => f.value)).toContain("'Inter', sans-serif");
    expect(brief.radii.map((r) => r.value)).toEqual(['12px']);
    expect(brief.spacing.map((s) => s.value)).toEqual(['24px', '32px']);
    expect(brief.shadows).toHaveLength(1);
  });

  it('reads the breakpoints and says the styling', async () => {
    const brief = await designBrief(project({ 'package.json': '{}', 'src/app.css': CSS }));

    expect(brief.styling).toBe('css');
    expect(brief.breakpoints.points).toEqual(expect.arrayContaining([{ name: expect.any(String), px: 768 }]));
  });

  it('carries DESIGN.md when the project has one and null when it does not', async () => {
    const withRules = await designBrief(project({ 'package.json': '{}', 'DESIGN.md': '# Design rules\n\n- Buttons are pill shaped.\n' }));
    const without = await designBrief(project({ 'package.json': '{}' }));

    expect(withRules.rules).toContain('Buttons are pill shaped');
    expect(without.rules).toBeNull();
  });

  it('gives the Tailwind scales when the project uses Tailwind', async () => {
    const brief = await designBrief(project({ 'package.json': '{"devDependencies":{"tailwindcss":"^4"}}', 'src/app.css': '@import "tailwindcss";\n@theme { --color-brand: #ff6a1a; }\n' }));

    expect(brief.styling).toBe('tailwind');
    expect(brief.typeScale.length).toBeGreaterThan(0);
    expect(brief.colours.map((c) => c.token)).toContain('--color-brand');
  });
});
