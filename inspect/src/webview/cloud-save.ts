import { CloudAct, type CloudDone } from '../cloud-work';

export type CloudSaved = { ok: boolean; text: string; url?: string };

const UNREACHED: CloudSaved = { ok: false, text: 'Could not reach Feega. Try again.' };

const pulled = ({ branch, pullUrl, pullError }: CloudDone): CloudSaved => (pullUrl ? { ok: true, text: `Pull request opened on ${branch}.`, url: pullUrl } : { ok: true, text: `Saved on ${branch}. ${pullError ?? ''}`.trim() });

const SAID: Partial<Record<CloudAct, (done: CloudDone) => CloudSaved>> = {
  [CloudAct.Save]: ({ branch }) => ({ ok: true, text: `Saved to GitHub on ${branch}.` }),
  [CloudAct.Pull]: pulled,
  [CloudAct.Copy]: ({ url }) => ({ ok: true, text: 'Your copy is ready.', url })
};

export function savedOf(act: CloudAct, done: CloudDone | null): CloudSaved | null {
  const said = SAID[act];
  if (!said) {
    return null;
  }
  if (!done) {
    return UNREACHED;
  }
  if (!done.branch && !done.url) {
    return { ok: done.ok, text: done.message ?? UNREACHED.text };
  }

  return said(done);
}
