const FILE_HEADER = 14;
const INFO_HEADER = 40;
const PALETTE_ENTRY = 4;
const ROW_ALIGN = 4;
const BITS = 8;

const hexBytes = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const toBase64 = (bytes: Uint8Array): string => {
  let out = '';

  for (let at = 0; at < bytes.length; at += 3) {
    const chunk = (bytes[at] << 16) | ((bytes[at + 1] ?? 0) << 8) | (bytes[at + 2] ?? 0);
    out += BASE64[(chunk >> 18) & 63] + BASE64[(chunk >> 12) & 63];
    out += at + 1 < bytes.length ? BASE64[(chunk >> 6) & 63] : '=';
    out += at + 2 < bytes.length ? BASE64[chunk & 63] : '=';
  }

  return out;
};

export function indexedBmp(width: number, height: number, palette: readonly string[], pixels: Uint8Array): string {
  const rowBytes = Math.ceil(width / ROW_ALIGN) * ROW_ALIGN;
  const offset = FILE_HEADER + INFO_HEADER + palette.length * PALETTE_ENTRY;
  const size = offset + rowBytes * height;
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);

  bytes[0] = 0x42;
  bytes[1] = 0x4d;
  view.setUint32(2, size, true);
  view.setUint32(10, offset, true);
  view.setUint32(14, INFO_HEADER, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, BITS, true);
  view.setUint32(46, palette.length, true);

  palette.forEach((hex, at) => {
    const [r, g, b] = hexBytes(hex);
    const place = FILE_HEADER + INFO_HEADER + at * PALETTE_ENTRY;
    bytes[place] = b;
    bytes[place + 1] = g;
    bytes[place + 2] = r;
  });

  for (let row = 0; row < height; row++) {
    const from = (height - 1 - row) * width;
    bytes.set(pixels.subarray(from, from + width), offset + row * rowBytes);
  }

  return toBase64(bytes);
}

export function cellsToPixels(cells: Uint8Array, cols: number, rows: number, cell: number): Uint8Array {
  const width = cols * cell;
  const pixels = new Uint8Array(width * rows * cell);
  const inner = cell - 1;

  for (let y = 0; y < rows * cell; y++) {
    if (y % cell === inner) {
      continue;
    }

    for (let x = 0; x < width; x++) {
      if (x % cell !== inner) {
        pixels[y * width + x] = cells[Math.floor(y / cell) * cols + Math.floor(x / cell)];
      }
    }
  }

  return pixels;
}
