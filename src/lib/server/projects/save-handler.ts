import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { Stack } from '../../../../cli/lib/scaffold/stacks';
import type { CloudCall } from '$lib/server/cloud-vm/api';
import { installUrlOf } from '$lib/server/cloud-vm/github';
import { MAX_DRAFT_NAME, STACK_FRAMEWORK } from '$lib/projects/draft';
import { projectPathOf } from '$lib/projects/paths';
import { hostOf } from './github-host';
import { asBearer, markSeen } from './handlers';
import { SaveRefusal, saveProject } from './save';

enum Http {
  Ok = 200,
  BadRequest = 400,
  Unauthorized = 401,
  Forbidden = 403,
  Conflict = 409
}

export const MAX_FILES = 2000;
export const MAX_BYTES = 4 * 1024 * 1024;

const NO_HUB = 'no-github';
const BAD_ASK = 'bad-request';
const TOO_BIG = 'too-big';
const NEW_REPO_ON_GITHUB = 'https://github.com/new';

const askSchema = z.object({
  stack: z.enum(Stack),
  name: z.string().trim().min(1).max(MAX_DRAFT_NAME),
  files: z.record(z.string().min(1), z.string()).refine((files) => Object.keys(files).length > 0 && Object.keys(files).length <= MAX_FILES)
});

const REFUSALS: Record<SaveRefusal, { status: Http; message: string }> = {
  [SaveRefusal.NameTaken]: { status: Http.Conflict, message: 'You already have a repo with that name. Pick another name.' },
  [SaveRefusal.NoPermission]: { status: Http.Forbidden, message: 'GitHub did not let Feega create a repo in your account. Create an empty repo on GitHub and push the downloaded patch to it.' },
  [SaveRefusal.NoAccess]: { status: Http.Forbidden, message: 'The repo was created, but Feega has no access to it. Give Feega access to it on GitHub, then open it with Open repo.' }
};

const fail = (status: Http, error: string, message: string, extra: object = {}) => json({ error, message, ...extra }, { status });

const sizeOf = (files: Record<string, string>) => Object.values(files).reduce((sum, text) => sum + new TextEncoder().encode(text).length, 0);

export async function saveHandler(call: CloudCall, body: Record<string, unknown>): Promise<Response> {
  if (!call.hub) {
    return fail(Http.Unauthorized, NO_HUB, 'Connect GitHub first.');
  }

  const parsed = askSchema.safeParse(body);
  if (!parsed.success) {
    return fail(Http.BadRequest, BAD_ASK, 'Nothing to save.');
  }

  const { stack, name, files } = parsed.data;
  if (sizeOf(files) > MAX_BYTES) {
    return fail(Http.BadRequest, TOO_BIG, 'The project is too big to save from here. Download the patch instead.');
  }

  const saved = await saveProject({ host: hostOf(call.hub), ask: { name, files } });
  if (!saved.ok) {
    const { status, message } = REFUSALS[saved.refusal];
    const installUrl = call.app ? installUrlOf(call.app.slug) : null;

    return fail(status, saved.refusal, message, { installUrl, fallbackUrl: NEW_REPO_ON_GITHUB });
  }

  const seen = await markSeen(asBearer(call.sessionToken, { name: saved.name, framework: STACK_FRAMEWORK[stack], repo: saved.repo, branch: saved.branch }));
  const { id } = seen.ok ? ((await seen.json()) as { id: string }) : { id: null };

  return json({ repo: saved.repo, branch: saved.branch, path: projectPathOf(saved.repo), id }, { status: Http.Ok });
}
