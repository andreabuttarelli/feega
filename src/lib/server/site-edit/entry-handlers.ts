import type { Studio } from './access';
import { entryDraftsOf, type EntryDraft } from './entry-drafts';
import { createEntry, listing, publishEntries, readEntry, removeEntry, saveEntry } from './entries';
import { behindGuard, Http, readAccess, writeAccess, type Reply } from './handlers';

type Body = Record<string, unknown> | null;

const reply = (status: Http, body: Record<string, unknown>): Reply => ({ status, body });
const bad = (error: string): Reply => reply(Http.BadRequest, { ok: false, error });
const DATE_CHARS = 10;
const NO_FILE = 'This file is not part of a content collection';

const who = (studio: Studio) => ({ userId: studio.userId, name: studio.editor.name });

async function withHub(studio: Studio, run: (hub: NonNullable<Studio['hub']>, drafts: EntryDraft[]) => Promise<Reply>, write = false): Promise<Reply> {
  const denied = await (write ? writeAccess(studio.hub, studio.site) : readAccess(studio.hub, studio.site));
  if (denied) {
    return denied;
  }

  return behindGuard(async () => run(studio.hub!, await entryDraftsOf(studio.db, studio.site)));
}

export const listCollections = (studio: Studio): Promise<Reply> =>
  withHub(studio, async (hub, drafts) => reply(Http.Ok, { ok: true, ...(await listing(hub, studio.site, drafts)) }));

export async function getEntry(studio: Studio, path: unknown): Promise<Reply> {
  if (typeof path !== 'string') {
    return bad('path is required');
  }

  return withHub(studio, async (hub, drafts) => {
    const text = await readEntry(hub, studio.site, drafts, path);

    return text === null ? reply(Http.NotFound, { ok: false, error: NO_FILE }) : reply(Http.Ok, { ok: true, text });
  });
}

export async function putEntry(studio: Studio, body: Body): Promise<Reply> {
  if (typeof body?.path !== 'string' || typeof body.text !== 'string') {
    return bad('path and text are required');
  }
  const { path, text } = body;

  return withHub(studio, async (hub, drafts) => {
    const refused = await saveEntry(studio.db, hub, studio.site, who(studio), drafts, path, text);

    return refused ? bad(refused) : reply(Http.Ok, { ok: true, pending: new Set([...drafts.map((draft) => draft.path), path]).size });
  });
}

export async function postEntry(studio: Studio, body: Body): Promise<Reply> {
  if (typeof body?.collection !== 'string' || typeof body.title !== 'string' || body.title.trim() === '') {
    return bad('collection and title are required');
  }
  const { collection, title } = body;

  return withHub(studio, async (hub, drafts) => {
    const made = await createEntry(studio.db, hub, studio.site, who(studio), drafts, collection, title.trim(), new Date().toISOString().slice(0, DATE_CHARS));

    return made.ok ? reply(Http.Ok, { ...made, pending: new Set([...drafts.map((draft) => draft.path), made.path]).size }) : bad(made.error);
  });
}

export async function deleteEntry(studio: Studio, body: Body): Promise<Reply> {
  if (typeof body?.path !== 'string') {
    return bad('path is required');
  }
  const { path } = body;

  return withHub(studio, async (hub, drafts) => {
    const refused = await removeEntry(studio.db, hub, studio.site, who(studio), drafts, path);

    return refused ? bad(refused) : reply(Http.Ok, { ok: true });
  });
}

export async function publishEntryDrafts(studio: Studio): Promise<Reply & { published: number }> {
  const drafts = await entryDraftsOf(studio.db, studio.site);
  if (drafts.length === 0) {
    return { status: Http.Ok, body: { ok: true }, published: 0 };
  }
  const denied = await writeAccess(studio.hub, studio.site);
  if (denied) {
    return { ...denied, published: 0 };
  }
  const out = await behindGuard(async () => reply(Http.Ok, { ok: true, sha: await publishEntries(studio.db, studio.hub!, studio.site, drafts) }));

  return { ...out, published: out.status === Http.Ok ? drafts.length : 0 };
}
