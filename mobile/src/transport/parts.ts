import { PART_KIND } from '../../../packages/share-protocol/src/phone-diet';

type Wire = { kind: string; [key: string]: any };

export function partsJoiner() {
  const held = new Map<string, string[]>();

  return (message: Wire): Wire | null => {
    if (message.kind !== PART_KIND) {
      return message;
    }

    const parts = held.get(message.id) ?? [];
    parts[message.at] = message.data;
    held.set(message.id, parts);
    if (parts.filter((part) => part !== undefined).length < message.of) {
      return null;
    }

    held.delete(message.id);

    return JSON.parse(parts.join('')) as Wire;
  };
}
