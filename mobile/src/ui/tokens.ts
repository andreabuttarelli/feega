import { TAP, color, face, font, leading, radius, space, type } from '../theme';

export { TAP, color, face, font, leading, radius, space, type };

export const stageColor = {
  ground: '#080808',
  stageBg: '#0a0a0a',
  missingBg: '#111111',
  yes: color.primary,
  yesInk: '#ff8a3d',
  no: '#004dff',
  noInk: '#7aa2ff',
  warm: '#ff8a3d',
  bodyInk: '#e6e6e6',
  pillBg: 'rgba(8,8,8,0.72)',
  actionBg: 'rgba(8,8,8,0.72)',
  actionBorder: 'rgba(255,255,255,0.5)',
  undoBorder: 'rgba(255,255,255,0.28)',
  trackBg: 'rgba(255,255,255,0.28)',
  trackNow: 'rgba(255,255,255,0.62)',
  switchBg: 'rgba(8,8,8,0.68)',
  switchActive: 'rgba(255,255,255,0.18)',
  switchBorder: 'rgba(255,255,255,0.18)',
  wipeEdge: 'rgba(255,255,255,0.9)',
  struckBg: 'rgba(255,255,255,0.04)',
  newLineBg: 'rgba(255,81,0,0.14)',
  shadow: '#000000'
} as const;

export const stageRadius = {
  card: 30,
  pill: 16,
  word: 14,
  segment: 2,
  button: 32,
  retry: 22,
  line: 10
} as const;

export const stageFont = {
  ask: 24,
  yes: 16,
  risk: 13,
  who: 14,
  button: 19,
  buttonSecondary: 17,
  answer: 44,
  switch: 13,
  diff: 18,
  badge: 12,
  wait: 15
} as const;

export const stageLeading = {
  ask: 29,
  yes: 21,
  risk: 18,
  who: 18,
  answer: 50,
  diff: 25,
  button: 23,
  wait: 21,
  badge: 16
} as const;

export const stageTrack = {
  ask: -0.84,
  answer: -1.76,
  button: -0.2
} as const;

export const stageSpace = {
  tight: 2,
  xs: 4,
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  gutter: 20,
  cardMargin: 24,
  pillH: 12,
  pillEnd: 8,
  wordH: 18,
  wordV: 8
} as const;

export const stageSize = {
  action: 64,
  undo: 56,
  secondaryWidth: 124,
  headAction: 40,
  avatar: 32,
  icon: 16,
  actionIcon: 24,
  undoIcon: 22,
  headIcon: 18,
  pillHeight: 32,
  switchHeight: 36,
  segmentHeight: 4,
  peekLift: 12,
  stackMax: 760,
  fallbackFace: 140
} as const;
