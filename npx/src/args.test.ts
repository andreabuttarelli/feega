import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LinkMode } from '../../inspect/src/host/review-link';
import { Browser, HostCommand, Output, RelayCommand, Run, Schedule, SignInMode, argsOf, opensBrowser, usageOf } from './args';
import { Mint } from '../../packages/share-protocol/src/operator';
import { Entry } from './project-choice';

describe('whether the browser opens by itself', () => {
  it('opens in a terminal a person is using', () => {
    expect(opensBrowser(Browser.Open, true)).toBe(true);
  });

  it('stays closed without a terminal, or with --no-open', () => {
    expect(opensBrowser(Browser.Open, false)).toBe(false);
    expect(opensBrowser(Browser.Stay, true)).toBe(false);
  });
});

describe('npx feega arguments', () => {
  it('no argument opens the current folder on a free port in the browser', () => {
    expect(argsOf([], resolve('/work'))).toEqual({ run: Run.Editor, dir: resolve('/work'), explicitDir: false, port: 0, browser: Browser.Open });
  });

  it('a folder, a port and --no-open', () => {
    expect(argsOf(['landing', '--port', '4100', '--no-open'], resolve('/work'))).toEqual({ run: Run.Editor, dir: resolve('/work', 'landing'), explicitDir: true, port: 4100, browser: Browser.Stay, entry: Entry.Project });
  });

  it('--port=N and an absolute folder', () => {
    expect(argsOf(['--port=4100', '/abs/app'], resolve('/work'))).toMatchObject({ dir: resolve('/abs/app'), port: 4100 });
  });

  it('--url takes the address of a running dev server, as a folder may follow', () => {
    expect(argsOf(['--url', 'localhost:5173', 'web'], resolve('/work'))).toEqual({ run: Run.Editor, dir: resolve('/work', 'web'), explicitDir: true, port: 0, browser: Browser.Open, url: 'http://localhost:5173', entry: Entry.Project });
    expect(argsOf(['--url=http://127.0.0.1:3000/x'], resolve('/work'))).toMatchObject({ url: 'http://127.0.0.1:3000' });
  });

  it('asks when no path and no flag says what to open', () => {
    expect(argsOf([], '/w')).not.toHaveProperty('entry');
  });

  it.each([
    [['web'], Entry.Project],
    [['--open'], Entry.Project],
    [['--yes'], Entry.Project],
    [['-y'], Entry.Project],
    [['--dashboard'], Entry.Dashboard]
  ])('%j sets the entry to %s', (argv, entry) => {
    expect(argsOf(argv, '/w')).toMatchObject({ run: Run.Editor, entry });
  });

  it('lists the prompt flags in the usage', () => {
    expect(usageOf()).toContain('--open');
    expect(usageOf()).toContain('--dashboard');
  });

  it('--url needs a web address', () => {
    expect(argsOf(['--url', 'nope nope'], '/w')).toEqual({ run: Run.Error, reason: 'the --url must be a web address like http://localhost:5173' });
    expect(argsOf(['--url'], '/w')).toMatchObject({ run: Run.Error });
  });

  it('--help and --version', () => {
    expect(argsOf(['--help'], '/w').run).toBe(Run.Help);
    expect(argsOf(['-h'], '/w').run).toBe(Run.Help);
    expect(argsOf(['--version'], '/w').run).toBe(Run.Version);
  });

  it('an unknown flag or a bad port is an error', () => {
    expect(argsOf(['--nope'], '/w')).toEqual({ run: Run.Error, reason: 'unknown option --nope' });
    expect(argsOf(['--port', 'x'], '/w')).toEqual({ run: Run.Error, reason: 'the port must be a number' });
  });

  it('the mcp command is always available and named in the help', () => {
    expect(argsOf(['mcp'], '/w')).toEqual({ run: Run.Mcp });
    expect(usageOf()).toMatch(/npx feega mcp/);
  });

  it('a folder named mcp is still a folder after a flag', () => {
    expect(argsOf(['--no-open', 'mcp'], resolve('/w'))).toMatchObject({ run: Run.Editor, dir: resolve('/w', 'mcp') });
  });

  it('connect takes the code of a Feega Cloud session', () => {
    expect(argsOf(['connect', 'abc.def'], resolve('/w'))).toEqual({ run: Run.Connect, code: 'abc.def', dir: resolve('/w') });
    expect(argsOf(['connect'], '/w')).toEqual({ run: Run.Error, reason: 'connect needs the code shown by Feega Cloud' });
    expect(usageOf()).toMatch(/npx feega connect <code>/);
  });

  it('keys send takes the code of the keys dialog and the secret keys to include', () => {
    expect(argsOf(['keys', 'send', '--code', 'fks_a.b'], resolve('/w'))).toEqual({ run: Run.KeysSend, code: 'fks_a.b', include: [], dir: resolve('/w') });
    expect(argsOf(['keys', 'send', '--code', 'fks_a.b', '--include', 'STRIPE_SECRET_KEY', '--include', 'DATABASE_URL'], resolve('/w'))).toEqual({ run: Run.KeysSend, code: 'fks_a.b', include: ['STRIPE_SECRET_KEY', 'DATABASE_URL'], dir: resolve('/w') });
  });

  it('keys send refuses a missing code, a missing value and what it does not know', () => {
    expect(argsOf(['keys', 'send'], '/w')).toEqual({ run: Run.Error, reason: 'keys send needs --code, shown by the keys dialog in Feega' });
    expect(argsOf(['keys', 'send', '--code'], '/w')).toEqual({ run: Run.Error, reason: 'keys send needs --code, shown by the keys dialog in Feega' });
    expect(argsOf(['keys', 'send', '--code', 'c', '--include'], '/w')).toEqual({ run: Run.Error, reason: '--include needs a key name' });
    expect(argsOf(['keys', 'send', '--code', 'c', '--all'], '/w')).toEqual({ run: Run.Error, reason: 'unknown option --all' });
    expect(argsOf(['keys'], '/w')).toEqual({ run: Run.Error, reason: 'keys needs a command: send' });
  });

  it('review-link prints the branch link, or the live room with --live', () => {
    expect(argsOf(['review-link'], resolve('/w'))).toEqual({ run: Run.ReviewLink, mode: LinkMode.Branch, dir: resolve('/w') });
    expect(argsOf(['review-link', '--live'], resolve('/w'))).toEqual({ run: Run.ReviewLink, mode: LinkMode.Live, dir: resolve('/w') });
    expect(argsOf(['review-link', '--x'], '/w')).toEqual({ run: Run.Error, reason: 'unknown option --x' });
    expect(usageOf()).toMatch(/npx feega review-link \[--live\]/);
  });

  it('sign-in signs this computer in to Feega and is named in the help', () => {
    expect(argsOf(['sign-in'], '/w')).toEqual({ run: Run.SignIn, mode: SignInMode.Browser });
    expect(argsOf(['sign-in', '--device'], '/w')).toEqual({ run: Run.SignIn, mode: SignInMode.Device });
    expect(argsOf(['sign-in', '--x'], '/w')).toEqual({ run: Run.Error, reason: 'unknown option --x' });
    expect(usageOf()).toMatch(/npx feega sign-in/);
  });

  it('the help names commands as feega once the global command is known', () => {
    expect(usageOf('feega')).toMatch(/Usage: feega connect <code>/);
    expect(usageOf('feega')).not.toMatch(/npx feega/);
  });
});

describe('npx feega pr-comment', () => {
  it('takes the report file, and the repository and pull request when given', () => {
    expect(argsOf(['pr-comment', 'report.json'], resolve('/w'))).toEqual({ run: Run.PrComment, file: resolve('/w', 'report.json') });
    expect(argsOf(['pr-comment', 'r.json', '--repo', 'a/b', '--pr', '7'], resolve('/w'))).toEqual({ run: Run.PrComment, file: resolve('/w', 'r.json'), repo: 'a/b', pr: 7 });
  });

  it('needs a report file and a numeric pull request', () => {
    expect(argsOf(['pr-comment'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['pr-comment', 'r.json', '--pr', 'x'], '/w')).toMatchObject({ run: Run.Error });
  });
});

describe('npx feega check', () => {
  it('takes the address, the routes and the output file', () => {
    expect(argsOf(['check', '--url', 'http://localhost:3000', '--routes', '/,/pricing', '--out', 'r.json'], resolve('/w'))).toEqual({
      run: Run.Check,
      url: 'http://localhost:3000',
      routes: ['/', '/pricing'],
      out: resolve('/w', 'r.json')
    });
  });

  it('writes report.json and checks the home page links by default', () => {
    expect(argsOf(['check', '--url', 'http://localhost:3000'], resolve('/w'))).toEqual({ run: Run.Check, url: 'http://localhost:3000', routes: [], out: resolve('/w', 'report.json') });
  });

  it('needs a web address and refuses unknown options', () => {
    expect(argsOf(['check'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['check', '--url', 'ftp://nope'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['check', '--url', 'http://a.test', '--x', '1'], '/w')).toMatchObject({ run: Run.Error });
  });
});

describe('npx feega import', () => {
  it('says the import is gone and where the tokens import is', () => {
    expect(argsOf(['import', 'https://a.figma.site'], '/w')).toEqual({ run: Run.Error, reason: 'the Figma Sites import is gone. To bring Figma colours, text styles and shadows, use Import from Figma in the Tokens tab.' });
  });
});

describe('npx feega score', () => {
  it('takes an address with or without a scheme', () => {
    expect(argsOf(['score', 'https://www.1752.vc'], resolve('/w'))).toEqual({ run: Run.Score, url: 'https://www.1752.vc/', output: Output.Table, out: resolve('/w', 'feega-score') });
    expect(argsOf(['score', '1752.vc'], resolve('/w'))).toMatchObject({ run: Run.Score, url: 'https://1752.vc/' });
  });

  it('takes a local dev server address', () => {
    expect(argsOf(['score', 'http://localhost:5173'], resolve('/w'))).toMatchObject({ run: Run.Score, url: 'http://localhost:5173/' });
    expect(argsOf(['score', 'localhost:3000'], resolve('/w'))).toMatchObject({ run: Run.Score, url: 'http://localhost:3000/' });
  });

  it('takes --json and --out', () => {
    expect(argsOf(['score', 'a.test', '--json', '--out', 'shots'], resolve('/w'))).toEqual({ run: Run.Score, url: 'https://a.test/', output: Output.Json, out: resolve('/w', 'shots') });
  });

  it('needs an address and refuses unknown options', () => {
    expect(argsOf(['score'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['score', 'ftp://nope'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['score', 'a.test', '--x'], '/w')).toMatchObject({ run: Run.Error });
  });

  it('is named in the help', () => {
    expect(usageOf()).toContain('npx feega score <address>');
  });
});

describe('npx feega wake', () => {
  it('takes the current folder, or the one given', () => {
    expect(argsOf(['wake'], resolve('/work'))).toEqual({ run: Run.Wake, dir: resolve('/work'), schedule: Schedule.Now });
    expect(argsOf(['wake', 'web'], resolve('/work'))).toEqual({ run: Run.Wake, dir: resolve('/work', 'web'), schedule: Schedule.Now });
    expect(argsOf(['wake', '--install', 'web'], resolve('/work'))).toEqual({ run: Run.Wake, dir: resolve('/work', 'web'), schedule: Schedule.Install });
    expect(argsOf(['wake', '--uninstall'], resolve('/work'))).toMatchObject({ schedule: Schedule.Uninstall });
  });

  it('refuses an option it does not know', () => {
    expect(argsOf(['wake', '--now'], '/w')).toEqual({ run: Run.Error, reason: 'unknown option --now' });
  });

  it('is named in the usage', () => {
    expect(usageOf()).toContain('npx feega wake');
  });

  it('wake settings: status by default with --status, and one change per flag', () => {
    const at = resolve('/work');

    expect(argsOf(['wake', '--status'], at)).toEqual({ run: Run.WakeSettings, dir: at, edit: null });
    expect(argsOf(['wake', '--pause', '1h'], at)).toEqual({ run: Run.WakeSettings, dir: at, edit: { pause: '1h' } });
    expect(argsOf(['wake', '--pause', 'tomorrow'], at)).toMatchObject({ edit: { pause: 'tomorrow' } });
    expect(argsOf(['wake', '--resume'], at)).toMatchObject({ edit: { pause: 'resume' } });
    expect(argsOf(['wake', '--budget', '5'], at)).toMatchObject({ edit: { budget: 5 } });
    expect(argsOf(['wake', '--tokens', '50000'], at)).toMatchObject({ edit: { tokens: 50000 } });
    expect(argsOf(['wake', '--auto-open'], at)).toMatchObject({ edit: { autoOpen: true } });
    expect(argsOf(['wake', '--no-auto-open'], at)).toMatchObject({ edit: { autoOpen: false } });
    expect(argsOf(['wake', '--data'], at)).toMatchObject({ edit: { data: true } });
    expect(argsOf(['wake', '--no-data'], at)).toMatchObject({ edit: { data: false } });
    expect(argsOf(['wake', '--off'], at)).toMatchObject({ edit: { enabled: false } });
    expect(argsOf(['wake', '--on'], at)).toMatchObject({ edit: { enabled: true } });
    expect(argsOf(['wake', '--skip', 'new-commits'], at)).toMatchObject({ edit: { skip: 'new-commits' } });
    expect(argsOf(['wake', '--unskip', 'new-commits'], at)).toMatchObject({ edit: { unskip: 'new-commits' } });
  });

  it('wake settings: refuses a value it cannot use', () => {
    expect(argsOf(['wake', '--pause', 'soon'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['wake', '--budget', 'many'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['wake', '--tokens', '0'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['wake', '--skip', 'nonsense'], '/w')).toMatchObject({ run: Run.Error });
  });
});

describe('npx feega pair', () => {
  it('serves the folder it runs in', () => {
    expect(argsOf(['pair'], resolve('/work/app'))).toMatchObject({ run: Run.Host, command: HostCommand.Pair, roots: [resolve('/work/app')] });
  });

  it('takes a folder and a name like the host does', () => {
    expect(argsOf(['pair', '--root', 'web', '--name', 'Mac'], resolve('/work'))).toMatchObject({ command: HostCommand.Pair, roots: [resolve('/work', 'web')], name: 'Mac' });
  });

  it('has no subcommand', () => {
    expect(argsOf(['pair', 'revoke'], '/w')).toMatchObject({ run: Run.Error });
  });
});

describe('npx feega host', () => {
  it('runs the host by default, with the roots and name it was given', () => {
    expect(argsOf(['host'], resolve('/work'))).toEqual({ run: Run.Host, command: HostCommand.Run, roots: [], web: undefined, relay: undefined, name: undefined });
    expect(argsOf(['host', '--root', 'web', '--root', '/abs/api', '--name', 'Studio Mac'], resolve('/work'))).toMatchObject({ roots: [resolve('/work', 'web'), resolve('/abs/api')], name: 'Studio Mac' });
  });

  it.each([
    ['install', HostCommand.Install],
    ['uninstall', HostCommand.Uninstall],
    ['revoke', HostCommand.Revoke],
    ['status', HostCommand.Status]
  ])('%s is a host command', (word, command) => {
    expect(argsOf(['host', word], '/w')).toMatchObject({ run: Run.Host, command });
  });

  it('refuses unsealed clients unless --allow-unsealed is given, which takes no value', () => {
    expect(argsOf(['host', '--allow-unsealed', '--root', 'web'], resolve('/work'))).toMatchObject({ run: Run.Host, allowUnsealed: true, roots: [resolve('/work', 'web')] });
    expect(argsOf(['host', '--root', 'web'], resolve('/work'))).toMatchObject({ allowUnsealed: undefined });
  });

  it('takes a relay and a web address from options', () => {
    expect(argsOf(['host', '--relay', 'wss://my.relay:8443/host', '--web', 'https://feega.example'], '/w')).toMatchObject({ relay: 'wss://my.relay:8443/host', web: 'https://feega.example' });
  });

  it('refuses an unknown command, an unknown option and a relay that is not a websocket address', () => {
    expect(argsOf(['host', 'fly'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['host', '--nope'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['host', '--relay', 'http://x'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['host', '--root'], '/w')).toMatchObject({ run: Run.Error });
  });

  it('is in the usage', () => {
    expect(usageOf()).toContain('npx feega host');
  });
});

describe('npx feega relay', () => {
  it('makes the signing key', () => {
    expect(argsOf(['relay', 'key'], '/w')).toEqual({ run: Run.Relay, command: RelayCommand.Key });
  });

  it('mints a host token for a host id', () => {
    expect(argsOf(['relay', 'token', '--host', '--sid', 'abcdefghij'], '/w')).toEqual({ run: Run.Relay, command: RelayCommand.Token, kind: Mint.Host, sid: 'abcdefghij', role: undefined, name: undefined, ttlS: undefined, relay: undefined, hostKey: undefined });
  });

  it('mints a client link with a role, a name, a lifetime and the relay', () => {
    expect(argsOf(['relay', 'token', '--client', '--sid', 'abcdefghij', '--relay', 'wss://my.relay:8443', '--role', 'viewer', '--name', 'Ada', '--ttl', '3600'], '/w')).toEqual({ run: Run.Relay, command: RelayCommand.Token, kind: Mint.Client, sid: 'abcdefghij', role: 'viewer', name: 'Ada', ttlS: 3600, relay: 'wss://my.relay:8443', hostKey: undefined });
  });

  it('refuses a token without a kind, a bad host id, a bad role, a bad lifetime and an unknown word', () => {
    expect(argsOf(['relay', 'token'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['relay', 'token', '--host', '--sid', 'NOPE'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['relay', 'token', '--client', '--role', 'owner'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['relay', 'token', '--host', '--ttl', '0'], '/w')).toMatchObject({ run: Run.Error });
    expect(argsOf(['relay', 'serve'], '/w')).toMatchObject({ run: Run.Error });
  });

  it('is in the usage text', () => {
    expect(usageOf()).toContain('feega relay token');
  });
});
