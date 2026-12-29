import { PenpotError, PenpotFailure, penpotLinkOf, type PenpotLink } from './client';
import { Release, type PenpotCredentials } from './credentials';
import { INSECURE_TEXT, TEXT_OF_FAILURE } from './penpot-import';

export type PenpotReadDeps = { credentials: PenpotCredentials; read: (link: PenpotLink, key: string) => Promise<unknown> };

const NO_LINK = 'Give the url of a Penpot file, or set PENPOT_URL in the .env of the project to a file link.';
const NO_TOKEN = 'No Penpot access token for this instance. Set PENPOT_TOKEN in the .env of the project, or add a token in Import from Penpot in Feega.';

const refusalOf = (base: string): Record<Exclude<Release, Release.Allowed>, string> => ({
  [Release.Insecure]: INSECURE_TEXT,
  [Release.NeedsConfirm]: `${base} is not confirmed for the Penpot token. Open Import from Penpot in Feega once and confirm it; tools never ask.`
});

export async function readPenpot({ credentials, read }: PenpotReadDeps, url?: string): Promise<unknown> {
  const link = penpotLinkOf(url ?? (await credentials.env()).file ?? '');
  if (!link) {
    throw new Error(NO_LINK);
  }

  const chosen = await credentials.keyFor(link.base);
  if (!chosen) {
    throw new Error(NO_TOKEN);
  }

  const release = credentials.release(link.base, chosen);
  if (release !== Release.Allowed) {
    throw new Error(refusalOf(link.base)[release]);
  }

  return read(link, chosen.key).catch((error: unknown) => {
    throw new Error(TEXT_OF_FAILURE[error instanceof PenpotError ? error.failure : PenpotFailure.Unreachable]);
  });
}
