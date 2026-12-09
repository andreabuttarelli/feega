import { describe, expect, it } from 'vitest';
import { previewer } from './variant-preview';

function setup(current: string | null = 'default') {
  const log: string[] = [];
  const preview = previewer({ current: () => current, show: (option) => log.push(`show:${option}`), write: (option) => log.push(`write:${option}`) });
  return { log, preview };
}

describe('variant preview', () => {
  it('shows the hovered option without writing', () => {
    const { log, preview } = setup();
    preview.hover('outline');

    expect(log).toEqual(['show:outline']);
  });

  it('reverts when the pointer leaves', () => {
    const { log, preview } = setup();
    preview.hover('outline');
    preview.leave();

    expect(log).toEqual(['show:outline', 'show:null']);
  });

  it('moves from one hovered option to the next', () => {
    const { log, preview } = setup();
    preview.hover('outline');
    preview.hover('ghost');

    expect(log).toEqual(['show:outline', 'show:ghost']);
  });

  it('shows nothing for the option already in effect', () => {
    const { log, preview } = setup('outline');
    preview.hover('outline');

    expect(log).toEqual([]);
  });

  it('does nothing on leave when nothing was previewed', () => {
    const { log, preview } = setup();
    preview.leave();

    expect(log).toEqual([]);
  });

  it('commits by writing and does not revert afterwards', () => {
    const { log, preview } = setup();
    preview.hover('outline');
    preview.commit('outline');
    preview.leave();

    expect(log).toEqual(['show:outline', 'write:outline']);
  });
});
