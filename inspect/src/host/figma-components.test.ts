import { describe, expect, it } from 'vitest';
import { Styling } from '@feega/figma-components/emit-style';
import { Framework } from '@feega/figma-components/import-plan';
import { designSystem, extrasFile, messyFile } from '@feega/figma-components/fixtures';
import { Proposal } from '@feega/figma-components/match';
import { chosenOf, draftsOf, editOffer, openOffer, readyOf, viewOf, type Download, type ProjectView } from './figma-components';
import { EditOp } from './figma-view';

const BUTTON = { file: 'src/components/ui/Button.tsx', name: 'Button', path: '../ui/Button', named: true, props: [{ key: 'variant', options: ['primary', 'secondary'] }, { key: 'label' }] };
const ACTION = { file: 'src/components/Action.tsx', name: 'Action', path: '../Action', named: true, props: [{ key: 'intent', options: ['main', 'quiet'] }, { key: 'text' }] };

const project = (existing: ProjectView['existing'] = []): ProjectView => ({ tokens: [], existing, framework: Framework.React, styling: Styling.ScopedCss, directory: 'src/components/figma', publicDir: 'public' });

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const served: Download = async () => ({ ok: true, bytes: PNG, extension: 'png' });
const refused: Download = async () => ({ ok: false, reason: 'Figma answered 403' });

const input = (file: unknown, images: Record<string, string> = {}) => ({ file: file as never, variables: {}, images });

const draft = (drafts: ReturnType<typeof draftsOf>, suffix: string) => drafts.find((entry) => entry.path.endsWith(suffix));

describe('the offer of a Figma file', () => {
  it('proposes Add for new components and Link for one the project has', async () => {
    const offer = await openOffer(input(designSystem()), project([BUTTON]), {}, served);
    const rows = viewOf(offer).rows;

    expect(rows.map((row) => [row.name, row.action])).toEqual([['Button', Proposal.Link], ['Icon', Proposal.Add], ['Card', Proposal.Add]]);
    expect(rows[0]).toMatchObject({ variants: 8, target: BUTTON.file });
  });

  it('shows each component rendered from its emitted stylesheet, with every variant', async () => {
    const [button] = viewOf(await openOffer(input(designSystem()), project(), {}, served)).rows;

    expect(button!.shown.map((variant) => variant.label)).toEqual(['primary', 'secondary']);
    expect(button!.shown[0]!.html).toContain('<button class="button" data-variant="primary">');
    expect(button!.css).toContain('.button[data-variant="secondary"]');
    expect(button!.states).toEqual(['hover', 'pressed', 'disabled']);
  });

  it('a messy file is listed whole, with what is wrong with it', async () => {
    const rows = viewOf(await openOffer(input(messyFile()), project(), {}, served)).rows;

    expect(rows.map((row) => row.name)).toEqual(['Toggle', 'Badge', 'Panel', 'Button']);
    expect(rows[0]!.variants).toBeGreaterThan(20);
    expect(rows[0]!.warnings.join('\n')).toContain('names an axis "colour" the set does not define');
    expect(rows[1]!.warnings.join('\n')).toContain('absolutely');
  });
});

describe('choosing what to do with a component', () => {
  it('Skip writes nothing for it and nothing that needs it', async () => {
    const offer = await openOffer(input(designSystem()), project(), {}, served);
    editOffer(offer, '4:1', { op: EditOp.Choose, action: Proposal.Skip });

    expect(draftsOf(offer).map((entry) => entry.path)).not.toContain('src/components/figma/Card.tsx');
    expect(chosenOf(offer)).toBe(2);
  });

  it('a Link waits for the person to confirm the property mapping', async () => {
    const offer = await openOffer(input(extrasFile()), project([ACTION]), {}, served);
    const action = viewOf(offer).rows.find((row) => row.name === 'Action')!;

    expect(action.action).toBe(Proposal.Link);
    expect(action.confirmed).toBe(false);
    expect(readyOf(offer)).toBe(false);
    expect(action.mapping.map(({ from, link }) => [from, link.to])).toEqual([['type', 'intent'], ['label', 'text'], ['density', null]]);

    editOffer(offer, '9:1', { op: EditOp.Confirm });

    expect(readyOf(offer)).toBe(true);
  });

  it('names that agree are matched without asking anything', async () => {
    const offer = await openOffer(input(designSystem()), project([BUTTON]), {}, served);
    const button = viewOf(offer).rows.find((row) => row.name === 'Button')!;

    expect(button.confirmed).toBe(true);
    expect(button.mapping.some((entry) => entry.uncertain)).toBe(false);
    expect(readyOf(offer)).toBe(true);
  });

  it('only a value without a counterpart is asked about', async () => {
    const offer = await openOffer(input(extrasFile()), project([ACTION]), {}, served);
    const action = viewOf(offer).rows.find((row) => row.name === 'Action')!;

    expect(action.mapping.filter((entry) => entry.uncertain).map((entry) => entry.from)).toEqual(['type']);
    editOffer(offer, '9:1', { op: EditOp.Map, link: { from: 'type', to: 'intent', values: { primary: 'main', secondary: 'quiet' } } });

    expect(viewOf(offer).rows.find((row) => row.name === 'Action')!.confirmed).toBe(true);
  });

  it('an edited mapping is what the instances and the stored link use', async () => {
    const offer = await openOffer(input(extrasFile()), project([ACTION]), {}, served);
    editOffer(offer, '9:1', { op: EditOp.Map, link: { from: 'type', to: 'intent', values: { primary: 'main', secondary: 'quiet' } } });
    editOffer(offer, '9:1', { op: EditOp.Confirm });
    const drafts = draftsOf(offer);

    expect(draft(drafts, 'Banner.tsx')!.content).toContain('<Action intent="quiet" text="Start" />');
    expect(JSON.parse(draft(drafts, 'figma-links.json')!.content).links['9:1'].mapping[0]).toEqual({ from: 'type', to: 'intent', values: { primary: 'main', secondary: 'quiet' } });
  });

  it('editing a mapping asks for a new confirmation', async () => {
    const offer = await openOffer(input(extrasFile()), project([ACTION]), {}, served);
    editOffer(offer, '9:1', { op: EditOp.Confirm });
    editOffer(offer, '9:1', { op: EditOp.Map, link: { from: 'density', to: null } });

    expect(readyOf(offer)).toBe(false);
  });

  it('linking to another component proposes that component mapping', async () => {
    const offer = await openOffer(input(designSystem()), project([BUTTON, ACTION]), {}, served);
    editOffer(offer, '1:1', { op: EditOp.Choose, action: Proposal.Link, target: ACTION.file });
    const button = viewOf(offer).rows.find((row) => row.name === 'Button')!;

    expect(button.target).toBe(ACTION.file);
    expect(button.mapping.find((entry) => entry.from === 'variant')!.link.to).toBe('intent');
    expect(button.confirmed).toBe(false);
  });
});

describe('image fills', () => {
  const urls = { a1b2c3d4: 'https://figma.test/a1b2c3d4' };

  it('a downloaded image lands in the public folder and the stylesheet points at it', async () => {
    const drafts = draftsOf(await openOffer(input(extrasFile(), urls), project(), {}, served));

    expect(draft(drafts, 'public/figma/a1b2c3d4.png')).toEqual({ path: 'public/figma/a1b2c3d4.png', content: PNG.toString('base64'), encoding: 'base64' });
    expect(draft(drafts, 'banner.css')!.content).toContain('url("/figma/a1b2c3d4.png")');
  });

  it('an image that could not be read is named with the layer and the reason', async () => {
    const offer = await openOffer(input(extrasFile(), urls), project(), {}, refused);

    expect(viewOf(offer).images).toEqual({ saved: 0, folder: 'public/figma', failed: [{ layer: 'Banner', reason: 'Figma answered 403' }] });
    expect(draftsOf(offer).some((entry) => entry.path.startsWith('public/'))).toBe(false);
  });

  it('an image Figma gave no link for says so', async () => {
    const offer = await openOffer(input(extrasFile()), project(), {}, served);

    expect(viewOf(offer).images.failed).toEqual([{ layer: 'Banner', reason: 'Figma gave no download link' }]);
  });
});
