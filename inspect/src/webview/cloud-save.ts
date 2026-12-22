const SAVE_PATH = '/api/cloud/sandbox/save';
const OFFLINE = 'Could not reach Feega. Try again.';

export type CloudSaved = { ok: boolean; text: string };

export async function cloudSave(project: string, send: typeof fetch = fetch): Promise<CloudSaved> {
  try {
    const response = await send(SAVE_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project }) });
    const body = await response.json();
    if (body.branch) {
      return { ok: true, text: `Saved to GitHub on ${body.branch}.` };
    }

    return { ok: Boolean(body.ok), text: String(body.message ?? OFFLINE) };
  } catch {
    return { ok: false, text: OFFLINE };
  }
}
