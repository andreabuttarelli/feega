import { describe, expect, it } from 'vitest';
import { InboxAct, type InboxItem } from '../../webview/inbox-item';
import { inboxShare, ShareKind, type InboxShare, type InboxShareState, type ShareMessage } from './inbox-share';

const item = (id: string, over: Partial<InboxItem> = {}): InboxItem => ({ id, agent: 'Designer', chat: 'c1', title: 'Pick a headline', body: 'Two are ready.', yes: 'Use it', answers: [], sure: false, undoes: [], at: 1, seen: false, later: false, busy: false, failure: null, replies: 0, tries: 0, ...over });

const SITE = 'site-1';

function network() {
  const nodes = new Map<string, { share: InboxShare; saved: InboxShareState | null; asks: string[]; items: InboxItem[] }>();
  const down = new Set<string>();
  let rid = 0;

  const join = (id: string, items: InboxItem[] = [], saved: InboxShareState | null = null) => {
    const node = { saved, asks: [] as string[], items, share: null as unknown as InboxShare };
    node.share = inboxShare({
      send: (to, message) => {
        if (down.has(id) || down.has(to)) {
          return;
        }
        nodes.get(to)?.share.hear({ id, name: id }, JSON.parse(JSON.stringify(message)) as unknown);
      },
      own: () => [{ key: SITE, name: 'Site', inbox: node.items }],
      act: (project, ask) => void node.asks.push(`${project}:${ask.act}:${ask.id}:${ask.text ?? ''}`),
      changed: () => undefined,
      save: (state) => void (node.saved = JSON.parse(JSON.stringify(state)) as InboxShareState),
      saved,
      newId: () => `r${(rid += 1)}`
    });
    nodes.set(id, node);

    return node;
  };
  const meet = (a: string, b: string) => {
    down.delete(a);
    down.delete(b);
    nodes.get(a)!.share.online({ id: b, name: b });
    nodes.get(b)!.share.online({ id: a, name: a });
  };
  const part = (a: string, b: string) => {
    down.add(b);
    nodes.get(a)!.share.offline(b);
  };

  return { join, meet, part, nodes };
}

const idsOn = (share: InboxShare) => share.rows().flatMap((one) => one.projects.flatMap((project) => project.inbox.map((row) => `${one.computer}/${project.key}/${row.id}`)));

describe('one Inbox on every computer', () => {
  it('shows the requests of each computer on the others, and a change as soon as it is published', () => {
    const net = network();
    const mini = net.join('mini', [item('note:1')]);
    const air = net.join('air', [item('note:2')]);
    net.meet('mini', 'air');

    expect(idsOn(air.share)).toEqual([`mini/${SITE}/note:1`]);
    expect(idsOn(mini.share)).toEqual([`air/${SITE}/note:2`]);

    mini.items = [item('note:1', { seen: true }), item('note:3')];
    mini.share.publish();

    expect(idsOn(air.share)).toEqual([`mini/${SITE}/note:1`, `mini/${SITE}/note:3`]);
    expect(air.share.rows()[0].projects[0].inbox[0].seen).toBe(true);
  });

  it('carries an answer to the computer that owns the request, and to no other', () => {
    const net = network();
    const mini = net.join('mini', [item('note:1')]);
    const air = net.join('air');
    const studio = net.join('studio');
    net.meet('mini', 'air');
    net.meet('mini', 'studio');

    air.share.ask('mini', SITE, { act: InboxAct.Reply, id: 'note:1', text: 'Use the second' });

    expect(mini.asks).toEqual([`${SITE}:reply:note:1:Use the second`]);
    expect(studio.asks).toEqual([]);
    expect(air.share.rows()[0].queued).toEqual([]);
  });

  it('keeps the list and the answer of a computer that is off, across a restart, and delivers once', () => {
    const net = network();
    const mini = net.join('mini', [item('note:1')]);
    const first = net.join('air');
    net.meet('mini', 'air');
    net.part('air', 'mini');

    first.share.ask('mini', SITE, { act: InboxAct.Yes, id: 'note:1' });
    expect(mini.asks).toEqual([]);

    const air = net.join('air', [], first.saved);
    expect(air.share.rows()).toMatchObject([{ computer: 'mini', online: false, queued: [{ project: SITE, id: 'note:1' }] }]);

    net.meet('mini', 'air');
    net.meet('mini', 'air');

    expect(mini.asks).toEqual([`${SITE}:yes:note:1:`]);
    expect(air.share.rows()).toMatchObject([{ computer: 'mini', online: true, queued: [] }]);
  });

  it('acts once on an answer that arrives twice because the receipt was lost', () => {
    const asks: string[] = [];
    const sent: ShareMessage[] = [];
    const share = inboxShare({ send: (_to, message) => void sent.push(message), own: () => [], act: (_project, ask) => void asks.push(ask.id), changed: () => undefined, save: () => undefined, saved: null, newId: () => 'r' });
    const message = { kind: ShareKind.Ask, rid: 'same', project: SITE, ask: { act: InboxAct.Yes, id: 'note:1' } };

    share.hear({ id: 'air', name: 'Air' }, message);
    share.hear({ id: 'air', name: 'Air' }, message);

    expect(asks).toEqual(['note:1']);
    expect(sent.filter((one) => one.kind === ShareKind.Taken)).toHaveLength(2);
  });

  it('ignores a message it cannot read and a computer that left the account', () => {
    const net = network();
    net.join('mini', [item('note:1')]);
    const air = net.join('air');
    net.meet('mini', 'air');

    for (const bad of [null, 'x', {}, { kind: ShareKind.Rows, projects: 'x' }, { kind: ShareKind.Rows, projects: [{ key: SITE, name: 'Site', inbox: [{ id: 1 }] }] }, { kind: ShareKind.Ask, rid: 'r', project: SITE, ask: { act: 'format', id: 'note:1' } }]) {
      air.share.hear({ id: 'mini', name: 'mini' }, bad);
    }
    expect(idsOn(air.share)).toEqual([`mini/${SITE}/note:1`]);
    expect(air.asks).toEqual([]);

    air.share.keepOnly(['studio']);
    expect(air.share.rows()).toEqual([]);
  });
});
