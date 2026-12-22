export type AppClue = { toolkit: string; label: string; why: string };

export type ClueFacts = { remote: string; branches: string[]; packages: string[]; docs: string };

type Read = (facts: ClueFacts) => string | null;

type ClueRow = { toolkit: string; label: string; why: Read };

export const MOST_APPS = 3;

const ISSUE_BRANCH = /(^|\/)[a-z]{2,6}-\d+(-|$)/i;

const usesPackage =
  (names: RegExp): Read =>
  ({ packages }) => {
    const found = packages.find((name) => names.test(name));

    return found ? `Your project uses ${found}` : null;
  };

const links =
  (address: string): Read =>
  ({ docs }) =>
    docs.includes(address) ? `Your README links to ${address}` : null;

const first =
  (...reads: Read[]): Read =>
  (facts) =>
    reads.map((read) => read(facts)).find((why) => why !== null) ?? null;

const branchNames: Read = ({ branches }) => {
  if (branches.some((name) => /linear/i.test(name))) {
    return 'Your branches mention Linear';
  }
  const issue = branches.find((name) => ISSUE_BRANCH.test(name));

  return issue ? `The branch ${issue} looks like a Linear issue` : null;
};

const onGithub: Read = ({ remote }) => (/github\.com[:/]/.test(remote) ? 'Your code is on GitHub' : null);

const ROWS: ClueRow[] = [
  { toolkit: 'linear', label: 'Linear', why: first(links('linear.app'), branchNames) },
  { toolkit: 'notion', label: 'Notion', why: first(usesPackage(/^@notionhq\//), links('notion.so')) },
  { toolkit: 'posthog', label: 'PostHog', why: usesPackage(/^posthog-/) },
  { toolkit: 'figma', label: 'Figma', why: first(usesPackage(/^@figma\//), links('figma.com')) },
  { toolkit: 'googleanalytics', label: 'Google Analytics', why: usesPackage(/^(react-ga4?|vue-gtag|ga-4-react)$/) },
  { toolkit: 'github', label: 'GitHub', why: onGithub }
];

export const appClues = (facts: ClueFacts): AppClue[] =>
  ROWS.flatMap(({ toolkit, label, why }) => {
    const reason = why(facts);

    return reason === null ? [] : [{ toolkit, label, why: reason }];
  }).slice(0, MOST_APPS);
