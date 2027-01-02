import { describe, expect, it } from 'vitest';
import { InboxAct, type InboxItem } from '../../webview/inbox-item';
import { awayAskOf, awayInboxes, ownInbox, ShareKind, type AwayInboxes, type AwayInboxState } from './inbox-share';

const item = (id: string, over: Partial<InboxItem> = {}): InboxItem => ({ id, agent: 'Designer', chat: 'c1', title: 'Pick a headline', body: 'Two are ready.', yes: 'Use it', answers: [], sure: false, undoes: [], at: 1, seen: false, later: false, busy: false, failure: null, replies: 0, tries: 0, ...over });

const SITE = 'site-1';

function network() {
  type Node = { away: AwayInboxes; own: ReturnType<typeof ownInbox>; saved: AwayInboxState; asks: string[]; items: InboxItem[]; open: boolean; publish: () => void };
  const nodes = new Map<string, Node>();
  const links = new Set<string>();
  let rid = 0;

  const copied = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

  const join = (id: string, items: InboxItem[] = [], saved: AwayInboxState = {}) => {
    const node = { saved, asks: [] as string[], items, open: true } as Node;
    node.own = ownInbox({
      projects: () => (node.open ? [{ key: SITE, name: 'Site', inbox: node.items }] : []),
      act: (project, ask) => void node.asks.push(`${project}:${ask.act}:${ask.id}:${ask.text ?? ''}`),
      save: () => node.publish(),
      saved: []
    });
    node.away = awayInboxes({
      say: (to, message) => {
        if (links.has(`${id}>${to}`)) {
          nodes.get(to)!.own.take(copied(message) as typeof message);
        }
      },
      changed: () => undefined,
      save: (state) => void (node.saved = copied(state) as AwayInboxState),
      saved,
      newId: () => `r${(rid += 1)}`
    });
    node.publish = () => nodes.forEach((other, name) => links.has(`${name}>${id}`) && other.away.hear({ id, name: id }, copied(node.own.rows())));
    nodes.set(id, node);

    return node;
  };
  const connect = (from: string, to: string) => {
    links.add(`${from}>${to}`);
    nodes.get(from)!.away.hear({ id: to, name: to }, copied(nodes.get(to)!.own.rows()));
  };
  const meet = (a: string, b: string) => {
    connect(a, b);
    connect(b, a);
  };
  const part = (a: string, b: string) => {
    links.delete(`${a}>${b}`);
  };

  return { join, meet, part };
}

const idsOn = (away: AwayInboxes) => away.rows([]).flatMap((one) => one.projects.flatMap((project) => project.inbox.map((row) => `${one.computer}/${project.key}/${row.id}`)));

describe('one Inbox on every computer', () => {
  it('shows the requests of each computer on the others, and a change as soon as it is published', () => {
    const net = network();
    const mini = net.join('mini', [item('note:1')]);
    const air = net.join('air', [item('note:2')]);
    net.meet('mini', 'air');

    expect(idsOn(air.away)).toEqual([`mini/${SITE}/note:1`]);
    expect(idsOn(mini.away)).toEqual([`air/${SITE}/note:2`]);

    mini.items = [item('note:1', { seen: true }), item('note:3')];
    mini.publish();

    expect(idsOn(air.away)).toEqual([`mini/${SITE}/note:1`, `mini/${SITE}/note:3`]);
    expect(air.away.rows(['mini'])[0].projects[0].inbox[0].seen).toBe(true);
  });

  it('carries an answer to the computer that owns the request, and to no other', () => {
    const net = network();
    const mini = net.join('mini', [item('note:1')]);
    const air = net.join('air');
    const studio = net.join('studio');
    net.meet('mini', 'air');
    net.meet('mini', 'studio');

    air.away.ask('mini', SITE, { act: InboxAct.Reply, id: 'note:1', text: 'Use the second' });

    expect(mini.asks).toEqual([`${SITE}:reply:note:1:Use the second`]);
    expect(studio.asks).toEqual([]);
    expect(air.away.rows(['mini'])[0].queued).toEqual([]);
  });

  it('keeps the list and the answer of a computer that is off, across a restart, and delivers once', () => {
    const net = network();
    const mini = net.join('mini', [item('note:1')]);
    const first = net.join('air');
    net.meet('mini', 'air');
    net.part('air', 'mini');

    first.away.ask('mini', SITE, { act: InboxAct.Yes, id: 'note:1' });
    expect(mini.asks).toEqual([]);

    const air = net.join('air', [], first.saved);
    expect(air.away.rows([])).toMatchObject([{ computer: 'mini', online: false, queued: [{ project: SITE, id: 'note:1', act: InboxAct.Yes }] }]);

    net.meet('mini', 'air');
    net.meet('mini', 'air');

    expect(mini.asks).toEqual([`${SITE}:yes:note:1:`]);
    expect(air.away.rows(['mini'])).toMatchObject([{ computer: 'mini', online: true, queued: [] }]);
  });

  it('acts once on an answer that arrives twice, also after a restart', () => {
    const asks: string[] = [];
    let kept: string[] = [];
    const start = () => ownInbox({ projects: () => [{ key: SITE, name: 'Site', inbox: [] }], act: (_project, ask) => void asks.push(ask.id), save: (taken) => void (kept = taken), saved: kept });
    const message = { kind: ShareKind.Ask as const, rid: 'same', project: SITE, ask: { act: InboxAct.Yes, id: 'note:1' } };

    start().take(message);
    start().take(message);
    expect(start().rows().taken).toEqual(['same']);
    expect(asks).toEqual(['note:1']);
  });

  it('keeps an answer for a project that is closed there, and delivers it when the project opens', () => {
    const net = network();
    const mini = net.join('mini', [item('note:1')]);
    const air = net.join('air');
    net.meet('mini', 'air');
    mini.open = false;

    air.away.ask('mini', SITE, { act: InboxAct.Yes, id: 'note:1' });
    mini.publish();
    expect(mini.asks).toEqual([]);

    mini.open = true;
    mini.publish();
    expect(mini.asks).toEqual([`${SITE}:yes:note:1:`]);
    expect(air.away.rows(['mini'])[0].queued).toEqual([]);
  });

  it('shows a request as opened at once while its computer is off, and keeps one mark for it', () => {
    const net = network();
    net.join('mini', [item('note:1')]);
    const air = net.join('air');
    net.meet('mini', 'air');
    net.part('air', 'mini');

    air.away.ask('mini', SITE, { act: InboxAct.Seen, id: 'note:1' });
    air.away.ask('mini', SITE, { act: InboxAct.Seen, id: 'note:1' });

    expect(air.away.rows([])[0].projects[0].inbox[0].seen).toBe(true);
    expect(air.away.rows([])[0].queued).toHaveLength(1);
  });

  it('keeps the newest requests when they do not all fit on the line', () => {
    const long = 'x'.repeat(6000);
    const many = Array.from({ length: 60 }, (_, at) => item(`note:${at}`, { at, body: long }));
    const own = ownInbox({ projects: () => [{ key: SITE, name: 'Site', inbox: many }], act: () => undefined, save: () => undefined, saved: [] });
    const sent = own.rows();

    expect(JSON.stringify(sent).length).toBeLessThan(130_000);
    expect(sent.projects[0].inbox.at(-1)?.id).toBe('note:59');
    expect(sent.projects[0].inbox.length).toBeGreaterThan(10);
  });

  it('leaves out a request too long for the line, and keeps the others', () => {
    const inbox = [item('note:1'), item('note:2', { at: 2, body: 'x'.repeat(130_000) })];
    const own = ownInbox({ projects: () => [{ key: SITE, name: 'Site', inbox }], act: () => undefined, save: () => undefined, saved: [] });

    expect(own.rows().projects[0].inbox.map((one) => one.id)).toEqual(['note:1']);
  });

  it('tells the other computers how many waiting requests did not fit', () => {
    const net = network();
    const body = 'x'.repeat(130_000);
    net.join('mini', [item('note:1'), item('note:2', { body }), item('note:3', { body }), item('note:4', { body, later: true })]);
    const air = net.join('air');
    net.meet('mini', 'air');

    expect(idsOn(air.away)).toEqual([`mini/${SITE}/note:1`]);
    expect(air.away.rows([])[0].unsent).toBe(2);
    expect(net.join('air', [], air.saved).away.rows([])[0].unsent).toBe(2);
  });

  it('refuses an act it does not know', () => {
    expect(awayAskOf(JSON.stringify({ project: SITE, ask: { act: 'format', id: 'note:1' } }))).toBeNull();
    expect(awayAskOf('nope')).toBeNull();
  });

  it('ignores a message it cannot read and a computer that left the account', () => {
    const net = network();
    net.join('mini', [item('note:1')]);
    const air = net.join('air');
    net.meet('mini', 'air');

    for (const bad of [null, 'x', {}, { kind: ShareKind.Rows, projects: 'x' }, { kind: ShareKind.Rows, projects: [{ key: SITE, name: 'Site', inbox: [{ id: 1 }] }] }]) {
      air.away.hear({ id: 'mini', name: 'mini' }, bad);
    }
    expect(idsOn(air.away)).toEqual([`mini/${SITE}/note:1`]);

    air.away.keepOnly(['studio']);
    expect(air.away.rows(['mini'])).toEqual([]);
  });
});
