const SAVE_PATH = '/api/cloud/sandbox/save';
const OFFLINE = 'Could not reach Feega. Try again.';

export type CloudSaved = { ok: boolean; text: string; url?: string };

export async function cloudSave(project: string, send: typeof fetch = fetch, { pull = false }: { pull?: boolean } = {}): Promise<CloudSaved> {
  try {
    const response = await send(SAVE_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pull ? { project, pull } : { project }) });
    const body = await response.json();
    if (!body.branch) {
      return { ok: Boolean(body.ok), text: String(body.message ?? OFFLINE) };
    }
    if (!pull) {
      return { ok: true, text: `Saved to GitHub on ${body.branch}.` };
    }

    return body.pullUrl ? { ok: true, text: `Pull request opened on ${body.branch}.`, url: body.pullUrl } : { ok: true, text: `Saved on ${body.branch}. ${body.pullError ?? ''}`.trim() };
  } catch {
    return { ok: false, text: OFFLINE };
  }
}
