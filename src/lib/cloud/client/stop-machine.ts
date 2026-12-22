const STOP_PATH = '/api/cloud/sandbox/stop';
const CONFLICT = 409;

export enum StopAnswer {
  Stopped = 'stopped',
  Unsaved = 'unsaved',
  Failed = 'failed'
}

export type StopOutcome = { answer: StopAnswer.Stopped } | { answer: StopAnswer.Failed } | { answer: StopAnswer.Unsaved; files: number; message: string };

export async function stopMachine(project: string, { discard }: { discard: boolean }, send: typeof fetch = fetch): Promise<StopOutcome> {
  const response = await send(STOP_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(discard ? { project, discard: true } : { project }) }).catch(() => null);
  if (response?.ok) {
    return { answer: StopAnswer.Stopped };
  }
  if (response?.status !== CONFLICT) {
    return { answer: StopAnswer.Failed };
  }

  const body = await response.json().catch(() => ({}));

  return { answer: StopAnswer.Unsaved, files: Number(body.files) || 0, message: String(body.message ?? '') };
}
