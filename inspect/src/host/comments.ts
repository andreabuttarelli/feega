import { ResolveAs, ToView, type Author, type ChangeRow, type ViewMessage } from '../messages';
import { ruleLineOf } from './design-rule';
import { GUEST_REFUSAL, GuestAnswer, type GuestComments } from './guest-comments';
import { isGuest } from '../../../packages/share-protocol/src/visitor';
import type { CloudApi, CloudComment, CloudRevisions, CommentDraft, RevisionChange } from './cloud-api';

export type CommentsCloud = {
  api: Pick<CloudApi, 'comments' | 'addComment' | 'resolve' | 'revisions' | 'publishRevision'>;
  sessionId: () => string | null;
};

const HOST_AUTHOR_ID = 'host';
const HOST_AUTHOR_NAME = 'Host';
const NO_REVIEW: CloudRevisions = { status: 'open', revisions: [] };

export function revisionChangesOf(rows: ChangeRow[]): RevisionChange[] {
  return rows.flatMap((row) => row.files.map((file) => ({ file, prop: row.prop, value: row.value })));
}

export function commentsHost(cloud: CommentsCloud | undefined, post: (message: ViewMessage) => unknown, changes: () => ChangeRow[], saveRule?: (line: string) => Promise<void>, guests?: GuestComments) {
  let last: CloudComment[] = [];
  let review: CloudRevisions = NO_REVIEW;

  const disabled = () => post({ kind: ToView.Comments, enabled: false, comments: [] });

  async function show() {
    const session = cloud?.sessionId();
    if (!cloud || !session) {
      await disabled();
      return;
    }
    try {
      last = await cloud.api.comments(session, false);
      review = await cloud.api.revisions(session);
      await post(shown());
    } catch (failure) {
      await post(shown((failure as Error).message));
    }
  }

  const shown = (error?: string, refusal?: { to: string; text: string }): ViewMessage => ({ kind: ToView.Comments, enabled: true, comments: [...last, ...(guests?.list() ?? [])], review, guestsOn: guests?.isOn(), ...(error && { error }), ...(refusal && { refusal }) });

  const isGuestComment = (id: string) => guests?.has(id) === true;

  async function setGuests(on: boolean) {
    guests?.setOn(on);
    await show();
  }

  const ruleOf = (id: string) => {
    const found = last.find((c) => c.id === id);

    return found ? ruleLineOf(found) : null;
  };

  async function change(run: (api: CommentsCloud['api'], session: string) => Promise<unknown>) {
    const session = cloud?.sessionId();
    if (!cloud || !session) {
      await disabled();
      return;
    }
    try {
      await run(cloud.api, session);
    } catch (failure) {
      await post(shown((failure as Error).message));
      return;
    }
    await show();
  }

  async function addGuest(by: Author, draft: CommentDraft) {
    const session = cloud?.sessionId();
    if (!guests || !session) {
      await disabled();
      return;
    }

    const result = guests.add(by.userId, draft.guestName ?? by.name, draft, session);
    if (result.answer !== GuestAnswer.Added) {
      await post(shown(undefined, { to: by.userId, text: GUEST_REFUSAL[result.answer] }));
      return;
    }
    await show();
  }

  async function replyToGuest(by: Author | undefined, draft: CommentDraft) {
    const session = cloud?.sessionId();
    if (session && draft.parentId) {
      guests?.reply(by ?? { userId: HOST_AUTHOR_ID, name: HOST_AUTHOR_NAME }, draft.parentId, draft.body, session);
    }
    await show();
  }

  return {
    show,
    add: (draft: CommentDraft, by?: Author) => (by && isGuest(by.userId) ? addGuest(by, draft) : draft.parentId && isGuestComment(draft.parentId) ? replyToGuest(by, draft) : change((api, session) => api.addComment(session, draft, by?.userId))),
    guestsOff: () => setGuests(false),
    guestsOn: () => setGuests(true),
    remove: async (id: string) => {
      guests?.remove(id);
      await show();
    },
    resolve: (id: string, as: ResolveAs = ResolveAs.Plain) => {
      if (isGuestComment(id)) {
        guests?.resolve(id);
        return show();
      }
      const rule = as === ResolveAs.DesignRule ? ruleOf(id) : null;

      return change(async (api, session) => {
        await api.resolve(session, id);
        if (rule !== null) {
          await saveRule?.(rule);
        }
      });
    },
    publish: (summary: string) => change((api, session) => api.publishRevision(session, summary, revisionChangesOf(changes())))
  };
}
