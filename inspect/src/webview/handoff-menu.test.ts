import { describe, expect, it } from 'vitest';
import { AccountState } from '../messages';
import { Code, type HandoffFacts } from '../host/handoff-facts';
import { Role } from './content-chrome';
import { SendBlock } from './ai-view';
import { ASK_ADMIN, AgentRoute, Gate, Item, NO_SITE_HINT, STEPS, StudioState, agentRoute, canHandoff, canInvite, menuOf, parseEmails, submitLabel, type MenuInput } from './handoff-menu';

const SITE = 'https://client.com';
const STUDIO = 'https://oh.feega.app/studio/client.com';

const facts = (over: Partial<HandoffFacts> = {}): HandoffFacts => ({ site: SITE, studio: STUDIO, role: 'admin', code: Code.Installed, keyNames: [], sites: [{ origin: SITE, source: 'package.json' }], framework: 'next', headers: 'vercel-json', feega: 'https://oh.feega.app', ...over });

const input = (over: Partial<MenuInput> = {}): MenuInput => ({ account: AccountState.SignedIn, visitor: Role.Agency, facts: facts(), ...over });

const gates = (over: Partial<MenuInput>) => menuOf(input(over)).items;

const closed = { [Item.Agent]: Gate.Hidden, [Item.SignIn]: Gate.Hidden, [Item.Setup]: Gate.Hidden, [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Hidden, [Item.Recheck]: Gate.Hidden, [Item.Rerun]: Gate.Hidden };

describe('menuOf, for a link the client can open', () => {
  it('a site waiting for its snippet offers the agent to install it', () => {
    expect(gates({ facts: facts({ code: Code.Missing }) })[Item.Agent]).toBe(Gate.Open);
  });

  it('a ready site gives the public Studio link to share', () => {
    expect(menuOf(input()).link).toBe(STUDIO);
  });

  it('no link before the snippet is installed', () => {
    expect(menuOf(input({ facts: facts({ code: Code.Missing }) })).link).toBeNull();
  });
});

describe('menuOf', () => {
  it('signed out shows only sign in, with the reason', () => {
    const menu = menuOf(input({ account: AccountState.SignedOut, facts: null }));

    expect(menu.items).toEqual({ ...closed, [Item.SignIn]: Gate.Open });
    expect(menu.studio).toBe(StudioState.Unknown);
    expect(menu.note).toBe('Sign in to hand this site off to a client.');
  });

  it('a waiting sign in keeps the sign in item', () => {
    expect(gates({ account: AccountState.Waiting, facts: null })[Item.SignIn]).toBe(Gate.Open);
  });

  it('a site that is not registered is not set up: setup, no invite, no Studio', () => {
    const menu = menuOf(input({ facts: facts({ studio: null }) }));

    expect(menu.studio).toBe(StudioState.NotSetUp);
    expect(menu.items).toEqual({ ...closed, [Item.Agent]: Gate.Open, [Item.Setup]: Gate.Open });
    expect(menu.note).toBe('');
    expect(menu.steps).toEqual(STEPS);
  });

  it('before the facts arrive it reads as not set up', () => {
    const menu = menuOf(input({ facts: null }));

    expect(menu.site).toBeNull();
    expect(menu.studio).toBe(StudioState.NotSetUp);
  });

  it('registered without the script waits for it: the agent installs it, check again, open Studio', () => {
    const menu = menuOf(input({ facts: facts({ code: Code.Missing }) }));

    expect(menu.studio).toBe(StudioState.WaitingForSnippet);
    expect(menu.items).toEqual({ ...closed, [Item.Agent]: Gate.Open, [Item.Recheck]: Gate.Open, [Item.Rerun]: Gate.Open, [Item.OpenStudio]: Gate.Open });
    expect(menu.note).toBe('Almost there: deploy your site so the change goes live.');
  });

  it('registered with the script is ready: invite and open Studio', () => {
    const menu = menuOf(input());

    expect(menu.studio).toBe(StudioState.Ready);
    expect(menu.items).toEqual({ ...closed, [Item.Invite]: Gate.Open, [Item.OpenStudio]: Gate.Open });
    expect(menu.note).toBe('Your client can edit this site');
  });

  it('a signed in non-admin is told to ask an admin', () => {
    const menu = menuOf(input({ facts: facts({ role: 'developer', studio: null }) }));

    expect(menu.note).toBe(ASK_ADMIN);
    expect(menu.items[Item.Setup]).toBe(Gate.Hidden);
  });

  it('a client visitor never sets up or invites', () => {
    const items = gates({ visitor: Role.Client, facts: facts({ studio: null }) });

    expect(items[Item.Setup]).toBe(Gate.Hidden);
    expect(gates({ visitor: Role.Client })[Item.Invite]).toBe(Gate.Hidden);
  });

  it('follows the org permissions of the signed in role', () => {
    const items = (role: string) => gates({ facts: facts({ role }) });

    expect(items('owner')).toMatchObject({ [Item.Invite]: Gate.Open, [Item.OpenStudio]: Gate.Open });
    expect(items('developer')).toMatchObject({ [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Open });
    expect(items('content_editor')).toMatchObject({ [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Open });
    expect(items('viewer')).toMatchObject({ [Item.Invite]: Gate.Hidden, [Item.OpenStudio]: Gate.Hidden });
  });

  it('splits emails on commas, spaces, semicolons and newlines, deduped', () => {
    expect(parseEmails('a@x.com, b@x.com;c@x.com\nd@x.com  A@x.com')).toEqual({ valid: ['a@x.com', 'b@x.com', 'c@x.com', 'd@x.com'], invalid: [] });
    expect(parseEmails('a@x.com, nope, b@x')).toEqual({ valid: ['a@x.com'], invalid: ['nope', 'b@x'] });
    expect(parseEmails('  ')).toEqual({ valid: [], invalid: [] });
  });

  it('the hand off needs a public address; emails are optional but all must be valid', () => {
    expect(canHandoff({ site: 'https://client.com', emails: 'a@client.com' })).toBe(true);
    expect(canHandoff({ site: ' https://client.com ', emails: ' a@client.com, b@client.com ' })).toBe(true);
    expect(canHandoff({ site: 'https://client.com', emails: '' })).toBe(true);
    expect(canHandoff({ site: 'client.com', emails: 'a@client.com' })).toBe(true);
    expect(canHandoff({ site: 'not a site', emails: 'a@client.com' })).toBe(false);
    expect(canHandoff({ site: '', emails: '' })).toBe(false);
    expect(canHandoff({ site: 'https://client.com', emails: 'a@client.com, a@client' })).toBe(false);
  });

  it('inviting someone else needs at least one valid email', () => {
    expect(canInvite({ site: 'https://client.com', emails: 'a@client.com b@client.com' })).toBe(true);
    expect(canInvite({ site: 'https://client.com', emails: '' })).toBe(false);
    expect(canInvite({ site: 'https://client.com', emails: 'a@client.com, x' })).toBe(false);
  });

  it('the button says what happens: set up, hand off, or hand off to N', () => {
    expect(submitLabel('')).toBe('Set up Studio');
    expect(submitLabel('  ')).toBe('Set up Studio');
    expect(submitLabel('a@client.com')).toBe('Hand off to client');
    expect(submitLabel('a@client.com, A@client.com')).toBe('Hand off to client');
    expect(submitLabel('a@client.com, b@client.com, c@client.com')).toBe('Hand off to 3 clients');
  });

  it('the menu carries the key names for the upload checkbox', () => {
    expect(menuOf(input({ facts: facts({ keyNames: ['API_TOKEN'] }) })).keyNames).toEqual(['API_TOKEN']);
    expect(menuOf(input({ facts: null })).keyNames).toEqual([]);
  });

  it('an unknown role leaves the server to decide', () => {
    expect(gates({ facts: facts({ role: null }) })).toMatchObject({ [Item.Invite]: Gate.Open, [Item.OpenStudio]: Gate.Open });
  });

  it('only the not-set-up state explains the steps', () => {
    expect(menuOf(input()).steps).toEqual([]);
    expect(menuOf(input({ facts: facts({ studio: null, role: 'developer' }) })).steps).toEqual([]);
    expect(menuOf(input({ account: AccountState.SignedOut, facts: null })).steps).toEqual([]);
  });

  it('the agent button carries a ready prompt for this project', () => {
    const menu = menuOf(input({ facts: facts({ studio: null }) }));

    expect(menu.prompt).toContain('feega-site.js');
    expect(menuOf(input({ facts: null })).prompt).toBe('');
  });

  it('a detected address explains where it came from, several are choices', () => {
    const one = menuOf(input({ facts: facts({ studio: null, sites: [{ origin: SITE, source: 'vercel.json' }] }) }));
    const two = menuOf(input({ facts: facts({ studio: null, sites: [{ origin: SITE, source: 'vercel.json' }, { origin: 'https://b.com', source: 'package.json' }] }) }));

    expect(one.siteHint).toBe('Detected from vercel.json.');
    expect(one.choices).toEqual([]);
    expect(two.siteHint).toBe('Detected from vercel.json. Found others, pick one or type yours.');
    expect(two.choices.map((choice) => choice.origin)).toEqual([SITE, 'https://b.com']);
  });

  it('nothing detected says to deploy first', () => {
    const menu = menuOf(input({ facts: facts({ studio: null, site: null, sites: [] }) }));

    expect(menu.siteHint).toBe(NO_SITE_HINT);
    expect(NO_SITE_HINT).toBe('Not online yet? Deploy first, then come back.');
  });

  it('with an agent ready the prompt is sent, otherwise the Agent tab opens its connect flow', () => {
    expect(agentRoute(null)).toBe(AgentRoute.Send);
    expect(agentRoute(SendBlock.NoAgent)).toBe(AgentRoute.Connect);
    expect(agentRoute(SendBlock.Choose)).toBe(AgentRoute.Connect);
    expect(agentRoute(SendBlock.Connecting)).toBe(AgentRoute.Connect);
  });
});
