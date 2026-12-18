enum Part {
  Last = 0,
  More = 1
}

const HEADER_BYTES = 1;

export function splitMessage(message: Uint8Array, maxPart: number): Uint8Array[] {
  const room = maxPart - HEADER_BYTES;
  const parts: Uint8Array[] = [];
  for (let at = 0; at === 0 || at < message.length; at += room) {
    const slice = message.subarray(at, at + room);
    const part = new Uint8Array(HEADER_BYTES + slice.length);
    part[0] = at + room < message.length ? Part.More : Part.Last;
    part.set(slice, HEADER_BYTES);
    parts.push(part);
  }

  return parts;
}

export class Reassembler {
  private held: Uint8Array[] = [];
  private size = 0;

  constructor(private readonly cap: number) {}

  push(part: Uint8Array): Uint8Array | null {
    if (part.length < HEADER_BYTES || (part[0] !== Part.Last && part[0] !== Part.More)) {
      throw new Error('bad part');
    }
    this.size += part.length - HEADER_BYTES;
    if (this.size > this.cap) {
      throw new Error('message too large');
    }
    this.held.push(part.subarray(HEADER_BYTES));
    if (part[0] === Part.More) {
      return null;
    }

    return this.take();
  }

  private take(): Uint8Array {
    const out = new Uint8Array(this.size);
    let at = 0;
    for (const piece of this.held) {
      out.set(piece, at);
      at += piece.length;
    }
    this.held = [];
    this.size = 0;

    return out;
  }
}
