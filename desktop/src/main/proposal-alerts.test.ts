import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ProposalState } from '../../../inspect/src/host/proposals/proposal';
import { saveProposal } from '../../../inspect/src/host/proposals/proposal-store';
import { changeSettings } from './wake-data';
import { proposalAlerts } from './proposal-alerts';

const folder = () => mkdtempSync(join(tmpdir(), 'proposal-alerts-'));

const offer = (root: string, id: string, state = ProposalState.Ready) =>
  saveProposal(root, { id, agent: 'Designer', project: 'shop', route: '/', line: 'Tightened the hero', variant: 'v', signal: { kind: 'new-commits', fingerprint: id }, state, at: '2026-12-20T10:00:00.000Z' });

function setup(enabled = true) {
  const notes: string[] = [];
  const clicks: (() => void)[] = [];
  const opened: string[] = [];
  const alerts = proposalAlerts({
    enabled: () => enabled,
    notify: (text, click) => (notes.push(text), clicks.push(click)),
    open: (dir, id) => void opened.push(`${dir}:${id}`)
  });

  return { alerts, notes, clicks, opened };
}

describe('desktop proposal alerts', () => {
  it('sends one notification per ready proposal, and none on the next pass', async () => {
    const root = folder();
    await offer(root, 'a');
    await offer(root, 'b', ProposalState.Accepted);
    const { alerts, notes } = setup();

    await alerts([root]);
    await alerts([root]);

    expect(notes).toEqual(['Designer: Tightened the hero']);
  });

  it('opens Feega at the proposal when the notification is clicked', async () => {
    const root = folder();
    await offer(root, 'a');
    const { alerts, clicks, opened } = setup();

    await alerts([root]);
    clicks[0]();

    expect(opened).toEqual([`${root}:a`]);
  });

  it('opens Feega straight away, without a notification, when auto-open is on', async () => {
    const root = folder();
    await offer(root, 'a');
    await changeSettings(root, { autoOpen: true }, Date.now());
    const { alerts, notes, opened } = setup();

    await alerts([root]);

    expect(notes).toEqual([]);
    expect(opened).toEqual([`${root}:a`]);
  });

  it('stays silent with Notifications off, and does not replay them when it is turned on', async () => {
    const root = folder();
    await offer(root, 'a');
    const off = setup(false);
    await off.alerts([root]);

    const on = setup(true);
    await on.alerts([root]);

    expect([...off.notes, ...on.notes]).toEqual([]);
  });
});
