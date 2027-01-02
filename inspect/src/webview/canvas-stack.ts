export enum CanvasNotice {
  NoSource = 'no-source',
  SkillHint = 'skill-hint',
  TelemetryNotice = 'telemetry-notice',
  MissingFont = 'font-notice',
  RemoteWrite = 'remote-write',
  CloudNewer = 'cloud-newer',
  Status = 'status'
}

export const LAYER_MAX = 3;

const LAYER_OFFSET_PX = 7;
const LAYER_SHRINK = 0.05;

export type Layer = { y: number; scale: number; visible: boolean };

export const layerOf = (depth: number, expanded: boolean): Layer =>
  expanded ? { y: 0, scale: 1, visible: true } : { y: 0 - depth * LAYER_OFFSET_PX, scale: 1 - depth * LAYER_SHRINK, visible: depth < LAYER_MAX };

export const arrivalOrder = <T>(shown: readonly T[], present: readonly T[]): T[] => [...shown.filter((id) => present.includes(id)), ...present.filter((id) => !shown.includes(id))];
