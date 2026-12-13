import { AccessError, GitHubStatus } from '$lib/server/cloud-vm/github';

export type PullHub = {
  openPull: (input: { repo: string; head: string; base: string; title: string; body: string; draft: boolean }) => Promise<{ url: string; number: number }>;
};

type Answer = { status: number; body: Record<string, unknown> };

enum Http {
  Ok = 200,
  BadRequest = 400,
  Forbidden = 403,
  Conflict = 409,
  Unprocessable = 422,
  BadGateway = 502
}

const REPO = /^[\w.-]+\/[\w.-]+$/;
const DRAFT = 'yes';

const refusal = (status: Http, error: string, message: string): Answer => ({ status, body: { error, message } });

const text = (input: Record<string, unknown>, field: string): string | null => {
  const value = input[field];

  return typeof value === 'string' ? value.trim() : null;
};

export async function openPullFor(hub: PullHub | null, raw: unknown): Promise<Answer> {
  if (!hub) {
    return refusal(Http.Conflict, 'github_not_connected', 'Connect GitHub for your team in the Feega settings first.');
  }
  const input = (raw ?? {}) as Record<string, unknown>;
  const [repo, head, base, title] = ['repo', 'head', 'base', 'title'].map((field) => text(input, field));
  const body = typeof input.body === 'string' ? input.body : null;
  if (!repo || !REPO.test(repo) || !head || !base || !title || body === null) {
    return refusal(Http.BadRequest, 'bad_request', 'Send repo (owner/name), head, base, title and body.');
  }

  try {
    return { status: Http.Ok, body: await hub.openPull({ repo, head, base, title, body, draft: input.draft === DRAFT }) };
  } catch (error) {
    if (error instanceof AccessError) {
      return refusal(Http.Forbidden, 'no_access', error.message);
    }
    if (error instanceof GitHubStatus && error.status === Http.Unprocessable) {
      return refusal(Http.Unprocessable, 'github_refused', 'GitHub refused it: the branch is not on GitHub, or a pull request is already open for it.');
    }

    return refusal(Http.BadGateway, 'github_unavailable', 'GitHub did not answer. Try again.');
  }
}
