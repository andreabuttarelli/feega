import { readFileSync } from 'node:fs';

const MODE = process.env.STUB_GH_MODE ?? 'ok';
const DATA = JSON.parse(readFileSync(process.env.STUB_GH_DATA ?? '/dev/null', 'utf8') || '{}');
const args = process.argv.slice(2);
const fail = (code, message) => (process.stderr.write(`${message}\n`), process.exit(code));

if (MODE === 'signedout') {
  fail(4, 'To get started with GitHub CLI, please run:  gh auth login');
}
if (MODE === 'offline') {
  fail(1, 'error connecting to api.github.com\ncheck your internet connection or https://githubstatus.com');
}

const flag = (name) => args[args.indexOf(name) + 1];
const items = DATA.items ?? {};
const pick = (item, fields) => Object.fromEntries(fields.split(',').filter((field) => field in item).map((field) => [field, item[field]]));

if (args[0] === 'api' && args[1] === 'graphql') {
  const query = args.find((arg) => arg.startsWith('query=')) ?? '';
  const asked = [...query.matchAll(/i(\d+):issueOrPullRequest\(number:(\d+)\)/g)].map((match) => match[2]);
  const repository = Object.fromEntries(asked.map((number) => [`i${number}`, items[number] ? { __typename: items[number].type, title: items[number].title, state: items[number].state } : null]));
  const errors = asked.filter((number) => !items[number]).map((number) => ({ type: 'NOT_FOUND', path: ['repository', `i${number}`], message: `Could not resolve to an issue or pull request with the number of ${number}.` }));
  process.stdout.write(JSON.stringify({ data: { repository }, ...(errors.length ? { errors } : {}) }));
  process.exit(errors.length ? 1 : 0);
}

if ((args[0] === 'pr' || args[0] === 'issue') && args[1] === 'view') {
  const item = items[args[2]];
  const wanted = args[0] === 'pr' ? 'PullRequest' : 'Issue';
  if (!item || item.type !== wanted) {
    fail(1, `GraphQL: Could not resolve to ${wanted === 'PullRequest' ? 'a PullRequest' : 'an Issue'} with the number of ${args[2]}. (repository.${wanted === 'PullRequest' ? 'pullRequest' : 'issue'})`);
  }
  process.stdout.write(JSON.stringify(pick(item, flag('--json'))));
  process.exit(0);
}

fail(1, `unknown command: ${args.join(' ')}`);
