import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NoticeLine from './NoticeLine.svelte';
import { CLOUD_NEWER_TEXT, cloudNewerLine } from './cloud-newer';

const URL = 'https://oh.feega.app/app/sandbox/11111111-1111-4111-8111-111111111111';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the Cloud newer notice', () => {
  it('shows the text, opens Cloud, and dismisses', () => {
    const onopen = vi.fn();
    const ondismiss = vi.fn();
    const line = cloudNewerLine({ project: 'p1', url: URL, rev: 'bbbb2222' }, { onopen, ondismiss });

    mounted = mount(NoticeLine, { target: document.body, props: { line } });
    flushSync();

    const notice = document.querySelector('[data-testid="notice-line"]');
    expect(notice?.textContent).toContain(CLOUD_NEWER_TEXT);

    const open = document.querySelector('[data-testid="notice-action"]') as HTMLButtonElement | null;
    expect(open?.textContent).toBe('Open in Cloud');
    open?.click();
    expect(onopen).toHaveBeenCalledWith(URL);

    const dismiss = document.querySelector('[data-testid="notice-other"]') as HTMLButtonElement | null;
    expect(dismiss?.textContent).toBe('Dismiss');
    dismiss?.click();
    expect(ondismiss).toHaveBeenCalledTimes(1);
  });
});
