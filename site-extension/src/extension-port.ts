import type { Edit } from '@feega/site-text/apply';
import { Preview, type Loaded, type Sent, type SitePort } from '@feega/cms-ui/port';
import { Ask, type CommitReply, type FieldsReply, type PagesReply, type Request } from './protocol';

export type ExtensionDeps = {
  origin: string;
  askBackground: (request: Request) => Promise<any>;
  askTab: (request: Request) => Promise<any>;
  navigate: (url: string) => Promise<void>;
  onPick: (handler: (id: string) => void) => () => void;
  onNavigated: (handler: (route: string) => void) => () => void;
};

export function extensionPort({ origin, askBackground, askTab, navigate, onPick, onNavigated }: ExtensionDeps): SitePort {
  let moving: Promise<void> = Promise.resolve();
  const tell = (request: Request) => void askTab(request);

  return {
    async pages() {
      const reply: PagesReply = await askBackground({ ask: Ask.Pages, origin });

      return reply.ok ? reply.pages : [];
    },
    async fields(): Promise<Loaded> {
      await moving;
      const reply: FieldsReply = await askTab({ ask: Ask.Fields });
      if (!reply.ok) {
        throw new Error(reply.error);
      }

      return { fields: reply.fields, preview: Preview.Live };
    },
    openPage(route) {
      moving = navigate(`${origin}${route}`);
    },
    draft: (id, text) => tell({ ask: Ask.Draft, id, text }),
    reset: (id) => tell({ ask: Ask.Reset, id }),
    rebase: (id, text) => tell({ ask: Ask.Rebase, id, text }),
    focus: (id) => tell({ ask: Ask.Focus, id }),
    onPick,
    onPage: onNavigated,
    async send(edits: Edit[]): Promise<Sent> {
      const reply: CommitReply = await askBackground({ ask: Ask.Commit, origin, edits });

      return reply.ok ? { ok: true, sha: reply.sha } : { ok: false, error: reply.error };
    }
  };
}
