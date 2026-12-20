import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import BentoSection from './BentoSection.svelte';

describe('BentoSection SSR', () => {
  it('renders all six bento cards cleanly on the server', () => {
    const { body } = render(BentoSection);

    expect(body).toContain('built for your team, your tools, and your stack');
    expect(body).toContain('works with any provider');
    expect(body).toContain('connected to your apps');
    expect(body).toContain('built for teams. remote &amp; real-time');
    expect(body).toContain('talk to your canvas');
    expect(body).toContain('open source. local-first');
    expect(body).toContain('runs on your stack');
  });
});
