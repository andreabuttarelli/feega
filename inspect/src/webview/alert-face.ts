import { identityOf, type FeegoLook, type NamedChat } from '../../../packages/faces/src';

export function alertLook(chats: NamedChat[], id: string, worn?: FeegoLook): FeegoLook | null {
  const chat = chats.find((one) => one.id === id);
  if (chat?.parent) {
    return worn ?? chat.face ?? null;
  }

  return worn ?? identityOf(chats, id)?.face ?? null;
}

export function facesOnce(draw: (look: FeegoLook) => Promise<string>) {
  const drawn = new Map<string, Promise<string>>();

  return (look: FeegoLook): Promise<string> => {
    const key = `${look.face}|${look.color}|${look.shape}`;
    const known = drawn.get(key);
    if (known) {
      return known;
    }
    const made = draw(look);
    drawn.set(key, made);
    made.catch(() => drawn.delete(key));

    return made;
  };
}
