import { describe, expect, it } from 'vitest';
import { pageHtml, pictureHtml, SAFE_POLICY } from './safe-html';

describe('a picture or page shown in a closed frame', () => {
  it('opens with a policy that allows no network and no script', () => {
    expect(SAFE_POLICY).toContain("default-src 'none'");
    expect(SAFE_POLICY).not.toContain('script-src');
    expect(SAFE_POLICY).not.toMatch(/https?:/);
  });

  it('puts the policy before anything the file says', () => {
    const html = pageHtml('<script>fetch("https://evil.example")</script><h1>x</h1>');

    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<script>'));
  });

  it('shows an SVG through an img so its scripts never run', () => {
    const html = pictureHtml('image/svg+xml', '<svg onload="alert(1)"><script>1</script></svg>', false);

    expect(html).toContain('<img');
    expect(html).not.toContain('<svg');
    expect(html).toContain('data:image/svg+xml');
  });

  it('leaves the picture background to the tile it sits in', () => {
    expect(pictureHtml('image/svg+xml', '<svg/>', false)).toContain('background:transparent');
  });

  it('shows a picture from base64', () => {
    expect(pictureHtml('image/png', 'AAAA', true)).toContain('data:image/png;base64,AAAA');
  });
});
