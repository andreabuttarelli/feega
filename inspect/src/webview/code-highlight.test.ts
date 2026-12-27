import { beforeAll, describe, expect, it } from 'vitest';
import { highlighted, loadHighlight } from './code-highlight';

describe('code highlighting', () => {
  beforeAll(loadHighlight);

  it('colours the languages of the chat', () => {
    const samples = { html: '<p class="a">x</p>', svelte: '<button onclick={go}>x</button>', css: 'a { color: red; }', js: 'const a = "x"', ts: 'const a: string = "x"', json: '{"a": 1}', sh: 'echo "x" | grep y' };

    for (const [lang, code] of Object.entries(samples)) {
      expect(highlighted(code, lang), lang).toContain('hljs-');
    }
  });

  it('knows the usual aliases', () => {
    expect(highlighted('echo "x"', 'shell')).toContain('hljs-');
    expect(highlighted('const a: number = 1', 'tsx')).toContain('hljs-');
    expect(highlighted('<p class="a">x</p>', 'vue')).toBeNull();
  });

  it('leaves a language it does not know as it is', () => {
    expect(highlighted('fn main() {}', 'rust')).toBeNull();
    expect(highlighted('x', '')).toBeNull();
  });

  it('escapes the code so no markup gets through', () => {
    const html = highlighted('<img src=x onerror=alert(1)><script>x</script>', 'html')!;

    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;');
  });
});
