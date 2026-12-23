import { describe, expect, it } from 'vitest';
import { designSystem, messyFile } from './fixtures';
import { Styling } from './emit-style';
import { Framework, planImport, type ImportRequest } from './import-plan';
import { Proposal } from './match';
import { serializeLinks, parseLinks } from './links';

const request = (overrides: Partial<ImportRequest> = {}): ImportRequest => ({
  file: designSystem(),
  tokens: [{ name: '--color-primary', value: '#1d4ed8' }],
  existing: [],
  links: {},
  framework: Framework.React,
  styling: Styling.ScopedCss,
  directory: 'src/components',
  ...overrides
});

const content = (plan: ReturnType<typeof planImport>, suffix: string) => plan.files.find((file) => file.path.endsWith(suffix))!.content;

describe('React emitter', () => {
  const plan = planImport(request());
  const button = content(plan, 'Button.tsx');

  it('variant axes are typed props and state variants are CSS states', () => {
    expect(button).toContain("variant?: \"primary\" | \"secondary\";");
    expect(button).toContain('data-variant={variant}');
    expect(content(plan, 'button.css')).toContain('.button:hover');
    expect(content(plan, 'button.css')).toContain('.button:disabled');
    expect(content(plan, 'button.css')).toContain('.button[data-variant="secondary"]');
    expect(content(plan, 'button.css')).toContain('.button[data-variant="secondary"] .button__label {');
    expect(button).not.toContain('state');
  });

  it('text, boolean and swap properties become props', () => {
    expect(button).toContain('label = "Button"');
    expect(button).toContain('showIcon = true');
    expect(button).toContain('icon?: ReactNode;');
    expect(button).toContain('{showIcon && icon}');
  });

  it('a value that matches a project token uses it, auto layout stays flex', () => {
    const css = content(plan, 'button.css');

    expect(css).toContain('background-color: var(--color-primary);');
    expect(css).toContain('display: flex;');
    expect(css).not.toContain('absolute');
  });

  it('a nested component imports its own file and passes overrides and the swapped icon', () => {
    const card = content(plan, 'Card.tsx');

    expect(card).toContain("import { Button } from './Button';");
    expect(card).toContain("import { Icon } from './Icon';");
    expect(card).toContain('<Button variant="primary" label="Buy now" showIcon icon={<Icon />} />');
  });
});

describe('Svelte emitter', () => {
  const plan = planImport(request({ framework: Framework.Svelte }));
  const button = content(plan, 'Button.svelte');

  it('uses Svelte 5 props, snippets for swaps and scoped styles', () => {
    expect(button).toContain('$props()');
    expect(button).toContain('{@render icon?.()}');
    expect(button).toContain('{#if showIcon}');
    expect(button).toContain('<style>');
    expect(content(plan, 'Card.svelte')).toContain("import Button from './Button.svelte';");
    expect(content(plan, 'Card.svelte')).toContain('{#snippet icon()}');
  });
});

describe('Tailwind', () => {
  it('writes utility classes with data and state modifiers and no stylesheet', () => {
    const plan = planImport(request({ styling: Styling.Tailwind }));
    const button = content(plan, 'Button.tsx');

    expect(plan.files.some((file) => file.path.endsWith('.css'))).toBe(false);
    expect(button).toContain('flex');
    expect(button).toContain('hover:');
    expect(button).toContain('data-[variant=secondary]:');
    expect(button).toContain('bg-[var(--color-primary)]');
  });
});

describe('matching an existing component', () => {
  const existing = [{ name: 'Button', path: '@/components/ui/Button', named: true }];

  it('proposes a link and never emits a duplicate', () => {
    const plan = planImport(request({ existing }));

    expect(plan.matches.find((match) => match.component.name === 'Button')).toMatchObject({ action: Proposal.Link, target: existing[0] });
    expect(plan.files.some((file) => file.path.includes('Button'))).toBe(false);
  });

  it('instances emit the linked component, and the link survives a round trip', () => {
    const plan = planImport(request({ existing }));
    const card = content(plan, 'Card.tsx');

    expect(card).toContain("import { Button } from '@/components/ui/Button';");
    expect(card).toContain('<Button variant="primary"');
    expect(parseLinks(serializeLinks(plan.links))['1:1']).toEqual(existing[0]);
  });

  it('a stored link is used on the next import, and the user can still choose Add', () => {
    const stored = planImport(request({ existing: [], links: { '1:1': existing[0]! } }));
    const added = planImport(request({ existing, decisions: { '1:1': Proposal.Add } }));

    expect(stored.files.some((file) => file.path.includes('Button'))).toBe(false);
    expect(added.files.some((file) => file.path.endsWith('Button.tsx'))).toBe(true);
  });
});

describe('a messy file still emits', () => {
  it('24 variants become one stylesheet with grouped rules', () => {
    const plan = planImport(request({ file: messyFile(), tokens: [] }));
    const css = content(plan, 'toggle.css');

    expect(css).toContain('.toggle[data-size="large"][data-kind="solid"]:hover');
    expect(plan.files.map((file) => file.path)).toContain('src/components/Panel.tsx');
  });
});
