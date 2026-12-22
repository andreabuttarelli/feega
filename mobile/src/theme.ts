export const color = {
  accent: '#0a84ff',
  accentInk: '#ffffff',
  orange: '#ff9f0a',
  primary: '#ff5100',
  primaryInk: '#ffffff',
  statusBg: 'rgba(255,81,0,0.14)',
  statusInk: '#ff8a3d',
  online: '#004dff',
  onlineRing: 'rgba(0,77,255,0.25)',
  offline: 'rgba(204,204,204,0.25)',
  card: '#282828',
  tile: '#313131',
  done: '#30d158',
  backdrop: '#1c1c1c',
  dialog: '#292929',
  panel: '#181818',
  text: '#cccccc',
  text2: 'rgba(204,204,204,0.6)',
  text3: 'rgba(204,204,204,0.4)',
  divider: 'rgba(204,204,204,0.12)',
  lineStrong: 'rgba(204,204,204,0.24)',
  input: '#282828',
  inputHover: '#313131',
  fieldBorder: '#3f3f3f',
  deckBehind: '#1d1d1d',
  scrim: 'rgba(0,0,0,0.65)',
  accentSoft: 'rgba(10,132,255,0.15)',
  thumb: '#5a5a5e',
  thumbInk: '#ffffff'
} as const;

export const radius = { sm: 4, lg: 10, full: 9999 } as const;

export const space = { s1: 4, s2: 8, s3: 12, s4: 16, gutter: 20, s6: 24, s8: 32, s12: 48 } as const;

export const TAP = 44;

export const font = { large: 36, title: 20, body: 15, label: 13, small: 12 } as const;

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
  large: { color: color.text, fontFamily: face.strong, fontSize: font.large, lineHeight: leading.l, letterSpacing: font.large * TRACK_LARGE },
  title: { color: color.text, fontFamily: face.strong, fontSize: font.title, lineHeight: leading.t, letterSpacing: font.title * TRACK_TITLE },
  body: { color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  label: { color: color.text, fontFamily: face.strong, fontSize: font.label, lineHeight: leading.m },
  small: { color: color.text, fontFamily: face.body, fontSize: font.small, lineHeight: leading.s },
  mono: { color: color.text, fontFamily: face.mono, fontSize: font.small, lineHeight: leading.s }
} as const;

export const prose = (size: number) => ({ fontSize: size, lineHeight: Math.round(size * 1.4) });
