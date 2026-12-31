import { describe, expect, it } from 'vitest';
import { RefType, type RefFact } from '../git-ref';
import { markdown, markdownParts, shownMedia, userHtml } from './ai-markdown';

describe('the chat markdown', () => {
  it('escapes raw html so an agent cannot inject markup', () => {
    expect(markdown('<img src=x onerror=alert(1)>')).not.toContain('<img');
    expect(markdown('<script>x</script>')).toContain('&lt;script&gt;');
  });

  it('renders code fences without touching their content', () => {
    expect(markdown('```ts\nconst a = **1**;\n```')).toContain('const a = **1**;</code></pre>');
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
    expect(markdown('```ts\nconst a = 1;')).toContain('const a = 1;</code></pre>');
  });

  it('gives every code block a copy button', () => {
    expect(markdown('```\nx\n```')).toContain('data-copy');
  });

  it('renders markdown images for http, https and root-relative urls', () => {
    shownMedia('https://feega.app/demo.png', '');
    expect(markdown('![Hero](https://feega.app/demo.png)')).toBe('<p><img src="https://feega.app/demo.png" alt="Hero" loading="lazy"></p>');
    expect(markdown('![Shot](/assets/shot.png)')).toBe('<p><img src="/assets/shot.png" alt="Shot" loading="lazy"></p>');
  });

  it('asks before it loads an image or a video from another site', () => {
    for (const html of [markdown('![x](https://evil.test/a.png?d=secret)'), markdownParts('![x](https://evil.test/a.mp4)\n\nend').stable.join('')]) {
      expect(html).not.toMatch(/<img|<video/);
      expect(html).toContain('data-remote="https://evil.test/a.');
      expect(html).toContain('evil.test</span>');
    }
  });

  it('loads what the running app serves without asking', () => {
    expect(markdown('![x](http://localhost:5173/a.png)')).toContain('<img src="http://localhost:5173/a.png"');
    expect(markdown('![x](http://localhost.evil.test/a.png)')).not.toContain('<img');
    expect(markdown('![x](//evil.test/a.png)')).not.toContain('<img');
  });

  it('renders markdown video tags for video extensions', () => {
    shownMedia('https://feega.app/demo.mp4', '');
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

  it('shows only the end of a path on the computer, in backticks or in prose', () => {
    const folder = '/private/tmp/try/.feega-worktrees/cd33';
    const chip = `<span class="path-chip" title="${folder}">cd33</span>`;

    expect(markdown(`I work in \`${folder}\`.`, inProject)).toBe(`<p>I work in ${chip}.</p>`);
    expect(markdown(`I work in ${folder}.`)).toBe(`<p>I work in ${chip}.</p>`);
    expect(markdown('`~/Sites/my app/`')).toContain('>my app</span>');
    expect(markdown('`C:\\Users\\a\\site`')).toContain('>site</span>');
  });

  it('names a file of an agent copy without the folder of the copy', () => {
    const file = '/private/tmp/try/.feega-worktrees/cd33/index.html';

    expect(markdown(`\`${file}\``, (path) => path)).toContain('<span class="name">index.html</span>');
  });

  it('keeps page addresses, urls and commands as they are', () => {
    expect(markdown('open /app/settings/profile and `/pricing`')).toBe('<p>open /app/settings/profile and <code>/pricing</code></p>');
    expect(markdown('https://a.com/home/x/y')).not.toContain('path-chip');
    expect(markdown('`cd /Users/a/site`')).toBe('<p><code>cd /Users/a/site</code></p>');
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

describe('GitHub reference chips in the chat markdown', () => {
  const facts: Record<string, RefFact | null> = {
    '#123': { type: RefType.Pull, title: 'Fix <b>login</b>' },
    '#9': { type: RefType.Issue, title: 'Crash' },
    'feat/chat-refs': { type: RefType.Branch, title: null },
    main: { type: RefType.Branch, title: null },
    '9d68d06201': { type: RefType.Commit, title: null },
    'site-wt': { type: RefType.Worktree, title: null }
  };
  const lookup = (token: string) => facts[token];
  const html = (text: string) => markdown(text, undefined, lookup);

  it('turns a number that exists into a chip', () => {
    const out = html('see #123 now');

    expect(out).toContain('class="link-chip ref-chip"');
    expect(out).toContain('data-ref="#123"');
    expect(out).toContain('data-type="pull"');
  });

  it('keeps a number that does not exist as text', () => {
    expect(html('item #1 is first')).toBe('<p>item #1 is first</p>');
    expect(html('color #333333')).toBe('<p>color #333333</p>');
  });

  it('keeps everything as text until the lookup knows', () => {
    expect(markdown('see #123', undefined, () => undefined)).toBe('<p>see #123</p>');
    expect(markdown('see #123')).toBe('<p>see #123</p>');
  });

  it('chips a branch with a slash in prose and any branch in backticks', () => {
    expect(html('on feat/chat-refs')).toContain('data-ref="feat/chat-refs"');
    expect(html('the `main` branch')).toContain('data-ref="main"');
    expect(html('the main branch')).toBe('<p>the main branch</p>');
  });

  it('chips a commit and a worktree', () => {
    expect(html('fixed in 9d68d06201')).toContain('data-type="commit"');
    expect(html('in `site-wt`')).toContain('data-type="worktree"');
  });

  it('leaves headings, code blocks and links alone', () => {
    expect(html('# Fix #123')).toBe('<h3>Fix #123</h3>');
    expect(html('```\n#123 feat/chat-refs\n```')).not.toContain('ref-chip');
    expect(html('[#123](https://github.com/a/b/pull/123)')).not.toContain('ref-chip');
  });

  it('still chips inside lists and tables', () => {
    expect(html('- fixed #123')).toContain('ref-chip');
    expect(html('| a |\n| - |\n| #123 |')).toContain('ref-chip');
  });

  it('escapes the title and the text around it, so nothing runs', () => {
    const out = html('<script>x</script> #123 <img src=x onerror=alert(1)>');

    expect(out).not.toContain('<script');
    expect(out).not.toContain('<img');
    expect(out).not.toContain('<b>login');
    expect(out).toContain('title="Fix &lt;b&gt;login&lt;/b&gt;"');
  });

  it('does not chip a token that is not a safe reference even if the lookup says yes', () => {
    const odd: Record<string, RefFact> = { '--x': { type: RefType.Branch, title: null } };

    expect(markdown('`--x`', undefined, (token) => odd[token])).toBe('<p><code>--x</code></p>');
  });
});

describe('a person message with references', () => {
  const lookup = (token: string): RefFact | undefined => (token === '#123' ? { type: RefType.Pull, title: null } : token === 'main' ? { type: RefType.Branch, title: null } : undefined);

  it('chips what exists and keeps the line breaks as text', () => {
    const out = userHtml('look at #123\nand `main` please', lookup);

    expect(out).toContain('data-ref="#123"');
    expect(out).toContain('data-ref="main"');
    expect(out).toContain('\nand ');
  });

  it('escapes everything else', () => {
    const out = userHtml('<img src=x onerror=alert(1)> #123 <script>', lookup);

    expect(out).not.toContain('<img');
    expect(out).not.toContain('<script');
    expect(out).toContain('&lt;img');
  });

  it('is plain escaped text when nothing is known', () => {
    expect(userHtml('a & b #123')).toBe('a &amp; b #123');
  });
});

describe('code blocks', () => {
  const lines = (count: number) => Array.from({ length: count }, (_, at) => `const v${at} = ${at};`).join('\n');

  it('keep the language of the fence and show its name', () => {
    const html = markdown('```ts\nconst a = 1;\n```');

    expect(html).toContain('data-lang="ts"');
    expect(html).toContain('<span class="lang">ts</span>');
  });

  it('read the language as the first word of the fence line', () => {
    expect(markdown('```Svelte title=x\n<p>a</p>\n```')).toContain('data-lang="svelte"');
  });

  it('show no language name when the fence has none', () => {
    const html = markdown('```\nx\n```');

    expect(html).not.toContain('data-lang');
    expect(html).not.toContain('class="lang"');
  });

  it('never let a hostile language name into the markup', () => {
    const html = markdown('```"><img src=x onerror=alert(1)>\nx\n```');

    expect(html).not.toContain('<img');
    expect(html).not.toContain('data-lang');
  });

  it('fold after twelve lines with a Show all button', () => {
    expect(markdown(`\`\`\`ts\n${lines(13)}\n\`\`\``)).toContain('data-fold');
    expect(markdown(`\`\`\`ts\n${lines(12)}\n\`\`\``)).not.toContain('data-fold');
  });

  it('keep the whole text in the block when folded, so Copy gets it all', () => {
    expect(markdown(`\`\`\`ts\n${lines(30)}\n\`\`\``)).toContain('const v29 = 29;');
  });

  it('are marked open while the fence is still streaming', () => {
    expect(markdown('```ts\nconst a = 1;')).toContain('data-open');
    expect(markdown('```ts\nconst a = 1;\n```')).not.toContain('data-open');
  });

  it('show in the person message the same way, escaped', () => {
    const html = userHtml('look\n```html\n<img src=x onerror=alert(1)>\n```\nthanks');

    expect(html).toContain('data-lang="html"');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('<img');
    expect(html).toContain('look');
    expect(html).toContain('thanks');
  });
});

describe('chat pictures', () => {
  const path = '/home/u/.feega/previews/abc/board--posters----5.png';

  it('shows no file chip for a picture made for the chat', () => {
    const html = markdown(`Here.\n\n${path}\n\n![](${path})`, () => path);

    expect(html).not.toContain('file-chip');
    expect(html).not.toContain('previews');
  });
});
