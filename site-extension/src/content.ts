import { mountOverlay } from '@feega/site-overlay/overlay';
import { textNodesOf } from '@feega/site-overlay/page-texts';
import { fieldsOf, type Field } from '@feega/site-text/fields';
import { Ask, type FieldsReply, type Request, type SourcesReply } from './protocol';

const GUARD = '__feegaSiteEditor';

const askBackground = <T>(request: object): Promise<T> => chrome.runtime.sendMessage(request);

function start() {
  const overlay = mountOverlay(document, { pick: (id) => void chrome.runtime.sendMessage({ ask: Ask.Pick, id }) });
  let loaded: Promise<FieldsReply> | null = null;

  async function load(): Promise<FieldsReply> {
    const sources = await askBackground<SourcesReply>({ ask: Ask.Sources, origin: location.origin });
    if (!sources.ok) {
      return sources;
    }
    const fields: Field[] = fieldsOf(textNodesOf(document).map((node) => node.data), sources.files);
    overlay.load(fields);

    return { ok: true, route: location.pathname, fields };
  }

  const ACTIONS: Partial<Record<Ask, (request: any) => unknown>> = {
    [Ask.Fields]: () => (loaded ??= load()),
    [Ask.Draft]: (request) => overlay.draft(request.id, request.text),
    [Ask.Reset]: (request) => overlay.reset(request.id),
    [Ask.Rebase]: (request) => overlay.rebase(request.id, request.text),
    [Ask.Focus]: (request) => overlay.focus(request.id)
  };

  chrome.runtime.onMessage.addListener((request: Request, _sender: unknown, reply: (value: unknown) => void) => {
    const action = ACTIONS[request.ask];
    if (!action) {
      return false;
    }
    void Promise.resolve(action(request)).then((answer) => reply(answer ?? { ok: true }));

    return true;
  });
}

const host = window as unknown as Record<string, boolean>;
if (!host[GUARD]) {
  host[GUARD] = true;
  start();
}
