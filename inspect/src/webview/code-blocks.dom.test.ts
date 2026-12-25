import { afterEach, describe, expect, it, vi } from 'vitest';
import { markdown } from './ai-markdown';
import { codeBlocks } from './code-blocks';
import { loadHighlight } from './code-highlight';

const ts = (lines = 2) => `\`\`\`ts\n${Array.from({ length: lines }, (_, at) => `const v${at} = ${at};`).join('\n')}\n\`\`\``;

let cleanup: (() => void) | null = null;

const host = (html: string) => {
  const node = document.createElement('div');
  node.innerHTML = html;
  document.body.append(node);
  cleanup = codeBlocks(node).destroy;

  return node;
};

const settle = () => new Promise((done) => setTimeout(done, 30));

afterEach(() => {
  cleanup?.();
  cleanup = null;
  document.body.innerHTML = '';
});

describe('code blocks in the chat', () => {
  it('colour a finished block and keep its text', async () => {
    const node = host(markdown(ts()));

    await vi.waitFor(() => expect(node.querySelector('code .hljs-keyword')).not.toBeNull());
    expect(node.querySelector('code')!.textContent).toBe('const v0 = 0;\nconst v1 = 1;');
    expect(node.querySelector('.code')!.hasAttribute('data-hl')).toBe(true);
  });

  it('leave a block that is still streaming as plain text', async () => {
    const node = host(markdown('```ts\nconst a = 1;'));
    await settle();

    expect(node.querySelector('code .hljs-keyword')).toBeNull();
  });

  it('colour a block that arrives later, without touching the ones done', async () => {
    const node = host(markdown(ts()));
    await settle();
    const first = node.querySelector('code')!;
    first.dataset.mark = 'same';
    node.insertAdjacentHTML('beforeend', markdown(ts(3)));
    await settle();

    expect(node.querySelectorAll('.code[data-hl]')).toHaveLength(2);
    expect(node.querySelector('code')!.dataset.mark).toBe('same');
  });

  it('colour a block again after a re-render, from the cache, without waiting', async () => {
    await loadHighlight();
    const node = host(markdown(ts()));
    await settle();
    node.innerHTML = markdown(ts());
    await Promise.resolve();

    expect(node.querySelector('code .hljs-keyword')).not.toBeNull();
  });

  it('escape the code so no markup gets through', async () => {
    const node = host(markdown('```html\n<img src=x onerror=alert(1)><script>x</script>\n```'));
    await settle();

    expect(node.querySelector('img')).toBeNull();
    expect(node.querySelector('script')).toBeNull();
    expect(node.querySelector('code')!.textContent).toBe('<img src=x onerror=alert(1)><script>x</script>');
  });

  it('leave an unknown language as plain text', async () => {
    const node = host(markdown('```rust\nfn main() {}\n```'));
    await settle();

    expect(node.querySelector('code span')).toBeNull();
    expect(node.querySelector('.code')!.hasAttribute('data-hl')).toBe(true);
  });

  it('show all when the button is pressed, and fold again', () => {
    const node = host(markdown(ts(20)));
    const block = node.querySelector('.code')!;
    const button = node.querySelector<HTMLButtonElement>('[data-fold]')!;

    expect(block.hasAttribute('data-folded')).toBe(true);
    button.click();
    expect(block.hasAttribute('data-folded')).toBe(false);
    expect(button.textContent).toBe('Show less');
    button.click();
    expect(block.hasAttribute('data-folded')).toBe(true);
    expect(button.textContent).toBe('Show all 20 lines');
  });

  it('copy the whole text, also when folded', () => {
    const write = vi.fn();
    Object.assign(navigator, { clipboard: { writeText: write } });
    const node = host(markdown(ts(20)));
    node.querySelector<HTMLButtonElement>('[data-copy]')!.click();

    expect(write).toHaveBeenCalledWith(expect.stringContaining('const v19 = 19;'));
    expect(node.querySelector('[data-copy]')!.textContent).toBe('Copied');
  });
});
