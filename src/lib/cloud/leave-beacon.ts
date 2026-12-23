export const LEAVE_PATH = '/api/cloud/sandbox/leave';

export type Beacon = (url: string, data: Blob) => boolean;

export function sendLeave(project: string, beacon: Beacon): boolean {
  return beacon(LEAVE_PATH, new Blob([JSON.stringify({ project })], { type: 'application/json' }));
}

export function leaveOnPageHide(project: () => string, beacon: Beacon): () => void {
  const leave = (): void => void sendLeave(project(), beacon);
  window.addEventListener('pagehide', leave);

  return () => window.removeEventListener('pagehide', leave);
}
