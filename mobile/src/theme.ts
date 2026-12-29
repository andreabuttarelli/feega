export const color = {
  accent: '#0a84ff',
  accentInk: '#ffffff',
  accentSoft: 'rgba(10,132,255,0.15)',
  accentFaint: 'rgba(10,132,255,0.08)',
  primary: '#ff5100',
  primaryInk: '#ffffff',
  statusBg: 'rgba(255,81,0,0.14)',
  statusInk: '#ff8a3d',
  errorBg: 'rgba(255,69,58,0.14)',
  errorInk: '#ff6961',
  warnBg: 'rgba(240,168,58,0.14)',
  warnInk: '#f0a83a',
  agentBlue: '#2563eb',
  feego: '#2a5cff',
  offline: '#4a4a4a',
  panel: '#0e0e0e',
  dialog: '#161616',
  card: '#181818',
  input: '#181818',
  tile: '#222222',
  inputHover: '#313131',
  bright: '#f2f2f2',
  text: '#cccccc',
  text2: '#a6a6a6',
  text3: '#8c8c8c',
  divider: '#2b2b2b',
  lineStrong: '#3d3d3d',
  fieldBorder: '#2b2b2b',
  paper: '#ffffff',
  paperInk: '#000000',
  black: '#000000',
  float: 'rgba(24,24,24,0.92)',
  scrim: 'rgba(0,0,0,0.65)'
} as const;

export const radius = { sm: 4, md: 6, lg: 10, full: 9999 } as const;

export const space = { s1: 4, s2: 8, s3: 12, s4: 16, gutter: 20, s6: 24, s8: 32, s12: 48 } as const;

export const TAP = 44;

export const font = { large: 36, title: 20, body: 15, label: 13, small: 12, field: 16 } as const;

export const face = {
  body: 'BdoGrotesk-Medium',
  strong: 'BdoGrotesk-Semibold',
  serif: 'InstrumentSerif-Regular',
  mono: 'FragmentMono-Regular'
} as const;

export const MONO = 'FragmentMono-Regular';

export const leading = { s: 16, m: 18, b: 22, t: 26, l: 38 } as const;

const TRACK_LARGE = -0.04;
const TRACK_TITLE = -0.02;

export const type = {
  large: { color: color.bright, fontFamily: face.strong, fontSize: font.large, lineHeight: leading.l, letterSpacing: font.large * TRACK_LARGE },
  title: { color: color.bright, fontFamily: face.strong, fontSize: font.title, lineHeight: leading.t, letterSpacing: font.title * TRACK_TITLE },
  body: { color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  label: { color: color.text, fontFamily: face.strong, fontSize: font.label, lineHeight: leading.m },
  small: { color: color.text, fontFamily: face.body, fontSize: font.small, lineHeight: leading.s },
  mono: { color: color.text, fontFamily: face.mono, fontSize: font.small, lineHeight: leading.s }
} as const;

export const prose = (size: number) => ({ fontSize: size, lineHeight: Math.round(size * 1.4) });
