import { describe, expect, it } from 'vitest';
import { stampControls } from './external-stamp';

describe('stampControls', () => {
  it('gives each control of a page without sources an address, in document order', () => {
    expect(stampControls('<a href="/x">go</a><button type="submit">ok</button><input name="q" />')).toBe('<a href="/x" data-feega-src="ext:1">go</a><button type="submit" data-feega-src="ext:2">ok</button><input name="q" data-feega-src="ext:3"/>');
  });

  it('leaves text, other tags and an address already there alone', () => {
    const page = '<div class="a"><span>a b</span><a data-feega-src="x.svelte:1:1" href="/y">y</a></div>';

    expect(stampControls(page)).toBe(page);
  });

  it('does not reach into scripts, styles, templates and comments', () => {
    const page = '<script>el.innerHTML = "<button>x</button>"</script><style>a{}</style><template><a>t</a></template><!-- <a href="/c">c</a> --><a href="/real">r</a>';

    expect(stampControls(page)).toBe('<script>el.innerHTML = "<button>x</button>"</script><style>a{}</style><template><a>t</a></template><!-- <a href="/c">c</a> --><a href="/real" data-feega-src="ext:1">r</a>');
  });

  it('is the same every time for the same page, so a replay finds the element it recorded', () => {
    const page = '<a href="/a">a</a><a href="/b">b</a>';

    expect(stampControls(page)).toBe(stampControls(page));
  });
});
