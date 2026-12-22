import { describe, expect, it } from 'vitest';
import { markdown } from './ai-markdown';

describe('the chat markdown', () => {
  it('escapes raw html so an agent cannot inject markup', () => {
    expect(markdown('<img src=x onerror=alert(1)>')).not.toContain('<img');
    expect(markdown('<script>x</script>')).toContain('&lt;script&gt;');
  });

  it('renders code fences without touching their content', () => {
    expect(markdown('```ts\nconst a = **1**;\n```')).toContain('<pre><code>const a = **1**;</code></pre>');
  });

  it('renders inline code, bold and italic', () => {
    expect(markdown('use `npm i` **now** and *later*')).toBe('<p>use <code>npm i</code> <strong>now</strong> and <em>later</em></p>');
  });

  it('links only http and https urls', () => {
    expect(markdown('[a](https://feega.app)')).toContain('<a href="https://feega.app"');
    expect(markdown('[a](javascript:alert(1))')).not.toContain('href');
  });

  it('renders lists and headings', () => {
    expect(markdown('# T\n- a\n- b')).toBe('<h3>T</h3><ul><li>a</li><li>b</li></ul>');
  });

  it('separates paragraphs on a blank line', () => {
    expect(markdown('a\n\nb')).toBe('<p>a</p><p>b</p>');
  });

  it('renders a GFM table with a header row and body rows', () => {
    const html = markdown('| Persona | Goal |\n| --- | --- |\n| Ana | Buy |\n| Bo | Browse |');

    expect(html).toContain('<table>');
    expect(html).toContain('<th>Persona</th>');
    expect(html.match(/<tr>/g)).toHaveLength(3);
    expect(html).toContain('<td>Bo</td>');
    expect(html).not.toContain('| ---');
  });

  it('keeps pipes inside a table cell escaped, never as html', () => {
    expect(markdown('| a |\n| - |\n| <b>x</b> |')).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('shows a table that is still streaming as plain text until the separator row arrives', () => {
    expect(markdown('| a | b |')).not.toContain('<table>');
    expect(markdown('| a | b |\n| ---')).not.toContain('<table>');
  });

  it('renders ordered lists, quotes and rules', () => {
    expect(markdown('1. one\n2. two')).toBe('<ol><li>one</li><li>two</li></ol>');
    expect(markdown('> quoted')).toBe('<blockquote><p>quoted</p></blockquote>');
    expect(markdown('a\n\n---\n\nb')).toBe('<p>a</p><hr><p>b</p>');
  });

  it('renders an unfinished code fence as code while it streams', () => {
    expect(markdown('```ts\nconst a = 1;')).toContain('<pre><code>const a = 1;</code></pre>');
  });

  it('gives every code block a copy button', () => {
    expect(markdown('```\nx\n```')).toContain('data-copy');
  });

  it('renders markdown images for http, https and root-relative urls', () => {
    expect(markdown('![Hero](https://feega.app/demo.png)')).toBe('<p><img src="https://feega.app/demo.png" alt="Hero" loading="lazy"></p>');
    expect(markdown('![Shot](/assets/shot.png)')).toBe('<p><img src="/assets/shot.png" alt="Shot" loading="lazy"></p>');
  });

  it('renders markdown video tags for video extensions', () => {
    expect(markdown('![Demo](https://feega.app/demo.mp4)')).toBe('<p><video src="https://feega.app/demo.mp4" controls playsinline preload="metadata" aria-label="Demo"></video></p>');
    expect(markdown('![Clip](/clip.WEBM?v=1#t=2)')).toBe('<p><video src="/clip.WEBM?v=1#t=2" controls playsinline preload="metadata" aria-label="Clip"></video></p>');
  });

  it('does not render media for unsafe schemes', () => {
    const html = markdown('![bad](javascript:alert(1))');

    expect(html).not.toContain('<img');
    expect(html).not.toContain('<video');
  });
});

describe('file chips in the chat markdown', () => {
  const inProject = (path: string): string | null => {
    if (path.startsWith('/Users/a/app/')) {
      return path.replace('/Users/a/app/', '');
    }

    return path.startsWith('/') || path.includes('missing') ? null : path;
  };

  it('turns a file link inside the project into a chip with its line range', () => {
    const html = markdown('see [page](file:///Users/a/app/src/routes/+page.svelte#L155-L178)', inProject);

    expect(html).toContain('class="file-chip"');
    expect(html).toContain('data-file="src/routes/+page.svelte"');
    expect(html).toContain('data-line="155"');
    expect(html).toContain('data-end="178"');
    expect(html).toContain(':155-178');
    expect(html).not.toContain('href');
  });

  it('shortens a long path to its name with the folder dimmed', () => {
    const html = markdown('[x](src/lib/components/deep/ThemeToggle.svelte)', inProject);

    expect(html).toContain('<span class="dir">deep/</span>ThemeToggle.svelte');
  });

  it('keeps a short path whole', () => {
    expect(markdown('[x](src/a.ts:3)', inProject)).toContain('<span class="name">src/a.ts</span>');
  });

  it('leaves a link outside the project as plain text', () => {
    expect(markdown('[passwd](file:///etc/passwd)', inProject)).toBe('<p>passwd</p>');
  });

  it('chips a path in backticks and keeps other code as code', () => {
    expect(markdown('`src/lib/x.ts:42`', inProject)).toContain('data-line="42"');
    expect(markdown('`npm i`', inProject)).toBe('<p><code>npm i</code></p>');
    expect(markdown('`src/missing/x.ts`', inProject)).toBe('<p><code>src/missing/x.ts</code></p>');
  });

  it('chips a path in prose only when the file exists', () => {
    expect(markdown('edit src/a/b.ts now', inProject)).toContain('data-file="src/a/b.ts"');
    expect(markdown('edit src/missing/b.ts now', inProject)).toBe('<p>edit src/missing/b.ts now</p>');
  });

  it('keeps the punctuation after a prose path outside the chip', () => {
    expect(markdown('edit src/a/b.ts.', inProject)).toMatch(/<\/button>\.<\/p>$/);
  });

  it('shows plain text until the host has answered', () => {
    expect(markdown('edit src/a/b.ts now', () => undefined)).toBe('<p>edit src/a/b.ts now</p>');
    expect(markdown('[x](src/a.ts)', () => undefined)).toBe('<p>x</p>');
  });

  it('never chips without a lookup, and keeps web links', () => {
    expect(markdown('edit src/a/b.ts')).toBe('<p>edit src/a/b.ts</p>');
    expect(markdown('[a](https://feega.app/src/a.ts)', inProject)).toContain('<a href="https://feega.app/src/a.ts"');
  });

  it('asks the lookup for every path it could chip, and not for urls', () => {
    const asked: string[] = [];
    markdown('src/a/b.ts and `src/c/d.ts:3` and [x](file:///Users/a/app/e.ts#L2) and https://x.io/a/b.ts', (path) => (asked.push(path), undefined));

    expect(asked.sort()).toEqual(['/Users/a/app/e.ts', 'src/a/b.ts', 'src/c/d.ts']);
  });
});
