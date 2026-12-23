import { inflateRawSync } from 'node:zlib';
import { decompress } from 'fzstd';
import { compileSchema, decodeBinarySchema } from 'kiwi-schema';
import type { Vec } from './vector-network';

export type Guid = { sessionID: number; localID: number };
export type Matrix = { m00: number; m01: number; m02: number; m10: number; m11: number; m12: number };
export type Rgba = { r: number; g: number; b: number; a: number };
export type Paint = { type: string; image?: { hash?: ArrayLike<number>; name?: string; dataBlob?: number }; color?: Rgba; opacity?: number; visible?: boolean; transform?: Matrix; stops?: { color: Rgba; position: number }[] };
export type Effect = { type: string; color?: Rgba; offset?: Vec; radius?: number; spread?: number; visible?: boolean };

export type FigmaNode = {
  guid: Guid;
  type?: string;
  name?: string;
  visible?: boolean;
  opacity?: number;
  size?: Vec;
  transform?: Matrix;
  parentIndex?: { guid: Guid; position: string };
  fillPaints?: Paint[];
  strokePaints?: Paint[];
  strokeWeight?: number;
  effects?: Effect[];
  cornerRadius?: number;
  rectangleTopLeftCornerRadius?: number;
  rectangleTopRightCornerRadius?: number;
  rectangleBottomRightCornerRadius?: number;
  rectangleBottomLeftCornerRadius?: number;
  rectangleCornerRadiiIndependent?: boolean;
  frameMaskDisabled?: boolean;
  isStateGroup?: boolean;
  strokeAlign?: string;
  strokeCap?: string;
  internalOnly?: boolean;
  stackMode?: string;
  stackSpacing?: number;
  stackHorizontalPadding?: number;
  stackVerticalPadding?: number;
  stackPaddingRight?: number;
  stackPaddingBottom?: number;
  stackPadding?: number;
  stackWrap?: string;
  stackPrimaryAlignItems?: string;
  stackCounterAlignItems?: string;
  stackPrimarySizing?: string;
  stackCounterSizing?: string;
  stackChildPrimaryGrow?: number;
  stackChildAlignSelf?: string;
  stackPositioning?: string;
  vectorData?: { vectorNetworkBlob?: number; normalizedSize?: Vec };
  fontName?: { family: string; style: string };
  fontSize?: number;
  lineHeight?: { value: number; units: string };
  letterSpacing?: { value: number; units: string };
  textAlignHorizontal?: string;
  textAutoResize?: string;
  textDecoration?: string;
  textData?: { characters: string };
  arcData?: { startingAngle: number; endingAngle: number; innerRadius: number };
  overrideKey?: Guid;
  symbolData?: { symbolID?: Guid; symbolOverrides?: NodePatch[] };
  derivedSymbolData?: NodePatch[];
};

export type NodePatch = Partial<FigmaNode> & { guidPath?: { guids: Guid[] } };

export type FigmaMeta = { fileKey?: string; pasteID?: number };

export type FigmaMessage = { meta: FigmaMeta; nodes: FigmaNode[]; blobs: Uint8Array[] };

const HEADER = 'fig-kiwi';
const HEADER_BYTES = HEADER.length + 4;
const LENGTH_BYTES = 4;
const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];
const FIGMA = /\(figma\)([A-Za-z0-9+/=]+)\(\/figma\)/;
const FIGMETA = /\(figmeta\)([A-Za-z0-9+/=]+)\(\/figmeta\)/;

const isZstd = (chunk: Uint8Array) => ZSTD_MAGIC.every((b, i) => chunk[i] === b);

const unpacked = (chunk: Uint8Array): Uint8Array => (isZstd(chunk) ? decompress(chunk) : inflateRawSync(chunk));

function chunksOf(archive: Buffer): Buffer[] {
  const chunks: Buffer[] = [];
  let at = HEADER_BYTES;
  while (at + LENGTH_BYTES <= archive.length) {
    const length = archive.readUInt32LE(at);
    chunks.push(archive.subarray(at + LENGTH_BYTES, at + LENGTH_BYTES + length));
    at += LENGTH_BYTES + length;
  }
  return chunks;
}

function metaOf(html: string): FigmaMeta {
  const code = html.match(FIGMETA)?.[1];
  if (!code) {
    return {};
  }

  try {
    return JSON.parse(Buffer.from(code, 'base64').toString('utf8')) as FigmaMeta;
  } catch {
    return {};
  }
}

export function messageOfArchive(archive: Buffer, meta: FigmaMeta): FigmaMessage | null {
  if (archive.subarray(0, HEADER.length).toString('latin1') !== HEADER) {
    return null;
  }

  try {
    const [schema, data] = chunksOf(archive);
    const decoded = compileSchema(decodeBinarySchema(unpacked(schema!))).decodeMessage(unpacked(data!)) as { nodeChanges?: FigmaNode[]; blobs?: { bytes: Uint8Array }[] };
    return { meta, nodes: decoded.nodeChanges ?? [], blobs: (decoded.blobs ?? []).map((b) => b.bytes) };
  } catch {
    return null;
  }
}

export function figmaMessage(html: string): FigmaMessage | null {
  const code = html.match(FIGMA)?.[1];

  return code ? messageOfArchive(Buffer.from(code, 'base64'), metaOf(html)) : null;
}
