import type { SupabaseClient } from '@supabase/supabase-js';
import { editsOf, fieldsOf } from '@feega/site-text/fields';
import type { Source } from '@feega/site-text/match';
import { Surface, type Editor, type SeoPlan } from '@feega/site-text/service';
import { isSeoOriginal, seoChangesOf } from '@feega/site-text/seo/drafts';
import { DraftKind, DraftStatus, markAs, settleDrafts, type Change } from './drafts';
import { Http, readSources, writeEdits, type Reply } from './handlers';
import { recordPublish, taping, type Taped } from './publishes';
import type { SiteHub } from './repo-port';
import { undoEnabled } from './undo-flag';
import type { Site } from './sites';

export enum Approval {
  Needed = 'needed',
  Granted = 'granted'
}

enum Way {
  Direct = 'direct',
  Approval = 'approval'
}

const WAY_OF: Record<DraftKind, Way> = {
  [DraftKind.Text]: Way.Direct,
  [DraftKind.Link]: Way.Direct,
  [DraftKind.Image]: Way.Approval,
  [DraftKind.Color]: Way.Approval,
  [DraftKind.Other]: Way.Approval
};

const NOTHING = 'There is nothing to publish';
const NOT_PUBLISHABLE = 'None of these changes can be published here yet';

export type Publisher = { db: SupabaseClient; hub: SiteHub | null; scope: Site & { orgId: string }; editor: Editor; surface?: Surface };

async function remember(db: SupabaseClient, scope: Publisher['scope'], editor: Editor, taped: Taped[]): Promise<void> {
  if (!undoEnabled()) {
    return;
  }
  for (const one of taped) {
    await recordPublish(db, scope, { userId: null, name: editor.name }, one).catch((error) => console.error('publish not recorded', error));
  }
}

const answer = (status: Http, body: Record<string, unknown>): Reply => ({ status, body });

const wayOf = (change: Change, approval: Approval): Way => (approval === Approval.Granted ? Way.Direct : WAY_OF[change.kind]);

export async function publishChanges({ db, hub, scope, editor, surface = Surface.Studio }: Publisher, changes: Change[], approval: Approval = Approval.Needed): Promise<Reply> {
  if (changes.length === 0) {
    return answer(Http.BadRequest, { ok: false, error: NOTHING });
  }
  const waiting = changes.filter((change) => wayOf(change, approval) === Way.Approval);
  const direct = changes.filter((change) => wayOf(change, approval) === Way.Direct);
  if (direct.length === 0) {
    await markAs(db, scope, waiting, DraftStatus.Pending);

    return answer(Http.Ok, { ok: true, published: 0, pending: waiting.length, skipped: 0 });
  }

  const read = await readSources(hub, scope);
  if (read.status !== Http.Ok) {
    return read;
  }
  const sources = read.body.files as Source[];
  const seoDirect = direct.filter((change) => isSeoOriginal(change.original));
  const textDirect = direct.filter((change) => !isSeoOriginal(change.original));
  const seo: SeoPlan[] = [...new Set(seoDirect.map((change) => change.route))].map((route) => ({ route, changes: seoChangesOf(seoDirect.filter((change) => change.route === route)), root: scope.root }));
  const routes = [...new Set(textDirect.map((change) => change.route))];
  const placed = routes.flatMap((route) => {
    const own = textDirect.filter((change) => change.route === route);
    const texts = new Map(own.map((change) => [change.original, change.text]));
    const fields = fieldsOf([...texts.keys()], sources, { route }).filter((field) => field.places.length > 0);

    return [{ fields, drafts: Object.fromEntries(fields.map((field) => [field.id, texts.get(field.text)!])) }];
  });
  const edits = [...new Map(placed.flatMap(({ fields, drafts }) => editsOf(fields, drafts)).map((edit) => [`${edit.file}|${edit.key ?? edit.before}|${edit.occurrence}`, edit])).values()];
  if (edits.length === 0 && seo.length === 0) {
    return answer(Http.Conflict, { ok: false, error: NOT_PUBLISHABLE, skipped: direct.length });
  }

  const taped: Taped[] = [];
  const written = await writeEdits(taping(hub!, taped), scope, edits, editor, surface, seo);
  if (written.status !== Http.Ok) {
    return written;
  }
  await remember(db, scope, editor, taped);
  const published = [...seoDirect, ...textDirect.filter((change) => placed.some(({ fields }) => fields.some((field) => field.text === change.original)))];
  await settleDrafts(db, scope, editor.name, published);
  await markAs(db, scope, waiting, DraftStatus.Pending);

  return answer(Http.Ok, { ok: true, sha: written.body.sha, published: published.length, pending: waiting.length, skipped: direct.length - published.length });
}
