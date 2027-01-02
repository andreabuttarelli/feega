import { parseFeego, type FeegoLook } from '../../../packages/faces/src';
import { faceSeed } from './chat-panels';
import { chatFaces } from './chat-faces.svelte';
import { lookBook } from './look-book.svelte';

type Looked = { chat: string; face: FeegoLook | null };

export function chatLook(chat: Looked): FeegoLook {
  const worn = chatFaces.worn(chat.chat);
  if (worn) {
    return worn;
  }
  if (chat.face) {
    return parseFeego(chat.face);
  }

  return lookBook.lookOf(faceSeed(chat.chat));
}
