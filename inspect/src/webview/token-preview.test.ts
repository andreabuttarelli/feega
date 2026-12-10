import { describe, expect, it } from 'vitest';
import { tokenPreview } from './token-preview';

const ledger = () => {
  const sent: string[] = [];
  const preview = tokenPreview({
    show: (name, value) => sent.push(`show ${name} ${value}`),
    release: (name) => sent.push(`release ${name}`),
    settle: (name, value) => sent.push(`settle ${name} ${value}`)
  });

  return { sent, preview };
};

describe('tokenPreview', () => {
  it('shows a value on the page as it is tried', () => {
    const { sent, preview } = ledger();
    preview.show('--color-brand', '#ff0000');

    expect(sent).toEqual(['show --color-brand #ff0000']);
  });

  it('gives the page back when the panel closes without saving', () => {
    const { sent, preview } = ledger();
    preview.show('--color-brand', '#ff0000');
    preview.close('--color-brand');

    expect(sent.at(-1)).toBe('release --color-brand');
  });

  it('keeps a saved value until the page itself shows it, never giving the old one back first', () => {
    const { sent, preview } = ledger();
    preview.show('--color-brand', '#ff0000');
    preview.save('--color-brand');
    preview.close('--color-brand');
    preview.caughtUp();

    expect(sent).toEqual(['show --color-brand #ff0000', 'settle --color-brand #ff0000']);
  });

  it('does nothing when nothing was tried', () => {
    const { sent, preview } = ledger();
    preview.close('--color-brand');
    preview.caughtUp();

    expect(sent).toEqual([]);
  });

  it('settles a saved value once', () => {
    const { sent, preview } = ledger();
    preview.show('--color-brand', '#ff0000');
    preview.save('--color-brand');
    preview.caughtUp();
    preview.caughtUp();

    expect(sent.filter((line) => line.startsWith('settle'))).toHaveLength(1);
  });
});
