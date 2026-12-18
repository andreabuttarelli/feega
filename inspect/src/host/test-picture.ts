export function webpBytes(w: number, h: number): Buffer {
  const buf = Buffer.alloc(40);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(32, 4);
  buf.write('WEBPVP8 ', 8, 'ascii');
  buf.writeUInt16LE(w, 26);
  buf.writeUInt16LE(h, 28);

  return buf;
}

export const PICTURE_DATA = `data:image/webp;base64,${webpBytes(1280, 800).toString('base64')}`;
