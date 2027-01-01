import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiState, type HostMessage } from '../messages';
import AiPanel from './AiPanel.svelte';
import { ai, chatState } from './ai-state.svelte';
import { opening } from './opening.svelte';

const cloud = vi.hoisted(() => ({ uploads: [] as { mimeType: string; data: string }[], hold: null as Promise<void> | null, fail: false }));

vi.mock('./cloud-picture', () => ({
  PICTURE_TEXT_ONLY: 'This chat takes text only.',
  shrinkPicture: async () => ({ mimeType: 'image/jpeg', data: 'SHRUNK' }),
  uploadOpeningPicture: async (picture: { mimeType: string; data: string }) => {
    cloud.uploads.push(picture);
    if (cloud.hold !== null) {
      await cloud.hold;
    }
    if (cloud.fail) {
      return { ok: false, message: 'refused' };
    }

    return { ok: true, id: 'pic-1', mimeType: picture.mimeType };
  }
}));

let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  cloud.uploads = [];
  cloud.hold = null;
  cloud.fail = false;
  Object.assign(ai, { agents: [], agent: null, agentsHeard: false, state: AiState.Idle, chat: null, items: [], images: false, pictures: {}, picked: [] });
  Object.assign(opening, { active: true, ready: false, pictures: true, problem: null });
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  Object.assign(opening, { active: false, ready: false, pictures: true, problem: null });
  Object.assign(ai, { pictures: {}, picked: [] });
});

const mountOpening = () => {
  const store = chatState();
  mounted = mount(AiPanel, { target: document.body, props: { store, column: true, context: null, tohost: (_message: HostMessage) => undefined, capture: async () => null } });
  flushSync();
};

const addPicture = async (data: string) => {
  ai.picked = [{ name: 'shot.png', data }];
  flushSync();
  await vi.waitFor(() => expect(document.querySelector('[data-testid=ai-shots]')).not.toBeNull());
};

const write = (text: string) => {
  const input = document.querySelector('[data-testid=ai-input]') as HTMLTextAreaElement;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
};

const holdUpload = () => {
  let release!: () => void;
  cloud.hold = new Promise<void>((resolve) => {
    release = resolve;
  });

  return release;
};

const shots = () => [...document.querySelectorAll('[data-testid=ai-shots] img')].map((image) => image.getAttribute('src'));

describe('a Cloud chat while the project opens', () => {
  it('keeps the shrunk bytes of the pictures it sends and carries them to the open project', async () => {
    mountOpening();
    await addPicture('ORIGINAL');
    write('look');
    (document.querySelector('[data-testid=ai-send]') as HTMLButtonElement).click();

    await vi.waitFor(() => {
      expect(cloud.uploads).toHaveLength(1);
      expect(ai.pictures['pic-1']).toEqual({ mimeType: 'image/jpeg', data: 'SHRUNK' });
    });
    expect(cloud.uploads[0]).toEqual({ mimeType: 'image/jpeg', data: 'SHRUNK' });
  });

  it('sends a message with only pictures', async () => {
    mountOpening();
    await addPicture('ORIGINAL');
    const send = document.querySelector('[data-testid=ai-send]') as HTMLButtonElement;
    expect(send.disabled).toBe(false);
    send.click();

    await vi.waitFor(() => expect(cloud.uploads).toHaveLength(1));
  });

  it('leaves what was typed and added while the picture uploads', async () => {
    mountOpening();
    await addPicture('ORIGINAL');
    write('look');
    const release = holdUpload();
    (document.querySelector('[data-testid=ai-send]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(document.querySelector('[data-testid=ai-picture-progress]')).not.toBeNull());
    write('later');
    await addPicture('LATER');
    release();

    await vi.waitFor(() => expect(cloud.uploads).toHaveLength(1));
    expect((document.querySelector('[data-testid=ai-input]') as HTMLTextAreaElement).value).toBe('later');
    expect(shots()).toEqual(['data:image/png;base64,LATER']);
  });

  it('gives back what failed in front of what was typed and added since', async () => {
    mountOpening();
    await addPicture('ORIGINAL');
    write('look');
    cloud.fail = true;
    const release = holdUpload();
    (document.querySelector('[data-testid=ai-send]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(document.querySelector('[data-testid=ai-picture-progress]')).not.toBeNull());
    write('later');
    await addPicture('LATER');
    release();

    await vi.waitFor(() => expect(document.querySelector('[data-testid=ai-image-notice]')).not.toBeNull());
    expect((document.querySelector('[data-testid=ai-input]') as HTMLTextAreaElement).value).toBe('look\nlater');
    expect(shots()).toEqual(['data:image/png;base64,ORIGINAL', 'data:image/png;base64,LATER']);
  });
});
