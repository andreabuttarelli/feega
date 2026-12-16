import type { Luma } from './ssim';

export enum Screen {
  Desktop = 'desktop',
  Phone = 'phone'
}

export const VIEWPORT: Record<Screen, { width: number; height: number }> = {
  [Screen.Desktop]: { width: 1440, height: 900 },
  [Screen.Phone]: { width: 390, height: 900 }
};

export type Asset = { body: Buffer; contentType: string };

export type Visited = { status: number; finalUrl: string; served: string; rendered: string; text: string; links: string[] };

export type Visit = { ok: true; page: Visited } | { ok: false; why: string };

export type Audit = { requests: number; external: string[]; missing: string[] };

export interface Crawler {
  visit(url: string, screen: Screen): Promise<Visit>;
  menuLinks(url: string): Promise<string[]>;
  get(url: string): Promise<Asset | null>;
  captured(): Map<string, Asset>;
  absent(): Set<string>;
}

export interface Judge {
  shoot(url: string, screen: Screen): Promise<Buffer>;
  lumaOf(png: Buffer): Promise<Luma>;
  sideBySide(left: Buffer, right: Buffer): Promise<Buffer>;
  audit(url: string, screen: Screen): Promise<Audit>;
}

export interface Served {
  baseUrl: string;
  close(): Promise<void>;
}

export interface Builder {
  install(dir: string, onLine: (line: string) => void): Promise<void>;
  build(dir: string, onLine: (line: string) => void): Promise<void>;
}

export type Files = Record<string, string | Buffer>;

export interface Sink {
  occupied(dir: string): Promise<boolean>;
  write(dir: string, files: Files): Promise<void>;
}
