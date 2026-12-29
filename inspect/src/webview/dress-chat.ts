import type { FeegoLook } from '../../../packages/faces/src';
import { ToHost, type HostMessage } from '../messages';
import { chatFaces } from './chat-faces.svelte';
import { feegoFace } from './feego-face.svelte';

export function dressChat(chat: string | null, look: FeegoLook, tohost: (message: HostMessage) => void): void {
  if (chat === null) {
    feegoFace.hear(look);
    tohost({ kind: ToHost.FeegoFaceSet, look });

    return;
  }

  chatFaces.wear(chat, look);
  tohost({ kind: ToHost.FeegoFaceSet, look, chat });
}
