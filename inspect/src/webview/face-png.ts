import { flushSync, mount, unmount } from 'svelte';
import { PAD, VIEW, type FeegoLook } from '../../../packages/faces/src';
import FeegoMark from './FeegoMark.svelte';
import { alertLook, facesOnce } from './alert-face';
import type { Portrait } from './alerts';
import { chatFaces } from './chat-faces.svelte';
import { feegoFace } from './feego-face.svelte';
import { Life } from './glance';
import type { ChatRow } from '../messages';

const SHOWN_SIZE = 64;
const PNG_SIZE = 192;

function markOf(look: FeegoLook): string {
  const host = document.createElement('div');
  const mark = mount(FeegoMark, { target: host, props: { size: SHOWN_SIZE, look, life: Life.Still } });

  try {
    flushSync();
    const svg = host.querySelector('svg')!;
    svg.setAttribute('viewBox', `${-PAD} ${-PAD} ${VIEW} ${VIEW}`);
    svg.setAttribute('width', String(PNG_SIZE));
    svg.setAttribute('height', String(PNG_SIZE));

    return new XMLSerializer().serializeToString(svg);
  } finally {
    void unmount(mark);
  }
}

async function pngOf(look: FeegoLook): Promise<string> {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markOf(look))}`;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = PNG_SIZE;
  canvas.height = PNG_SIZE;
  canvas.getContext('2d')!.drawImage(image, 0, 0, PNG_SIZE, PNG_SIZE);

  return canvas.toDataURL('image/png');
}

const drawn = facesOnce(pngOf);

export const alertPortrait =
  (chats: () => ChatRow[]): Portrait =>
  async (chat) => {
    const look = alertLook(chats(), chat, feegoFace.look, chatFaces.worn(chat));

    return look ? drawn(look) : null;
  };
