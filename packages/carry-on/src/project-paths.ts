export const GENERATED_DIRS = ['node_modules', '.git', '.next', '.svelte-kit', '.turbo', '.cache', '.vite', '.output', '.nuxt', 'dist', 'build'];

export const FEEGA_DIR = '.feega';

export enum Place {
  Saved = 'saved',
  Machine = 'machine'
}

type Row = { place: Place; why: string };

const saved = (why: string): Row => ({ place: Place.Saved, why });

const machine = (why: string): Row => ({ place: Place.Machine, why });

export const FEEGA_PLACES: Record<string, Row> = {
  agents: saved('project agents and their memory'),
  boards: saved('boards, their code and images'),
  flows: saved('flow maps and their screenshots'),
  views: saved('data views and their functions'),
  variants: saved('page variants; the host keeps unshared ones out with its own ignore file'),
  personas: saved('review personas'),
  routines: saved('routines; the host keeps their next-run, hook and run files out with its own ignore file'),
  plugins: saved('project plugins'),
  'skills-proposed': saved('skills an agent proposed'),
  proposals: saved('pending proposals the team reviews'),
  welcomed: saved('one mark per person who saw the welcome, so a rebuilt machine does not repeat it'),
  'swarm.json': saved('agent team'),
  'design.json': saved('design settings'),
  'nav.json': saved('navigation'),
  'workspace.json': saved('workspace layout'),
  'settings.json': saved('project settings; secret-looking content is held back'),
  'governance.json': saved('what agents may do'),
  'figma-links.json': saved('Figma links'),
  'ignored.json': saved('what the person chose to ignore'),
  'reviews.json': saved('persona review notes'),
  'swipes.json': saved('swipe decisions'),
  'goals.json': saved('project goals'),
  'never-again.json': saved('what the person asked agents not to suggest again'),
  'face.json': saved('how Feego looks in this project'),
  'deploys.json': saved('last deploy of each target; a local project commits it'),
  'deploy.sh': saved('deploy command of the project; secret-looking content is held back'),
  'deploy-staging.sh': saved('staging deploy command; secret-looking content is held back'),
  'MEMORY.md': saved('shared memory'),
  'memory-log.jsonl': saved('shared memory log'),
  '.gitattributes': saved('merge rules of the memory files'),
  'first-request.json': machine('a one-shot request the host reads once and deletes'),
  cache: machine('derived, rebuilt by the host'),
  preview: machine('copies of the app made for variants'),
  previews: machine('pictures shown in private chats, kept in the home folder'),
  signals: machine('what the host last saw; the host ignores it itself'),
  chats: machine('private conversations; the host ignores them itself'),
  attachments: machine('files attached to private chats; the host ignores them itself'),
  talks: machine('voice talks; the host ignores them itself'),
  visual: machine('screen captures; the host ignores them itself'),
  'locks.json': machine('live field locks, dead with the session'),
  'phone-link.lock': machine('which process holds the link, kept in the home folder'),
  backups: machine('settings backups kept per machine'),
  inbox: machine('messages agents left for the person; private like the chats they come from'),
  outbox: machine('messages being sent from this machine'),
  'proposals-undo': machine('undo copies of applied proposals'),
  editors: machine('running editors of this machine: port, pid and token'),
  'profile.json': machine('the person, kept in their home folder'),
  'command.json': machine('the person, kept in their home folder'),
  whisper: machine('speech models kept in the home folder'),
  runs: machine('agent runs kept in the home folder'),
  'import-runtime': machine('browser runtime kept in the home folder'),
  'blood-stt': machine('dictation engine and its models, kept in the home folder'),
  'agent-costs.json': machine('what each agent cost the person, kept in their home folder'),
  'phone-free.lock': machine('which process answers the phone with no project open, kept in the home folder'),
  'phone-free.want': machine('which process waits to answer the phone, kept in the home folder')
};

const placeOfName = (name: string): Place => FEEGA_PLACES[name]?.place ?? Place.Saved;

export const FEEGA_ON_MACHINE: string[] = Object.keys(FEEGA_PLACES).filter((name) => FEEGA_PLACES[name].place === Place.Machine);

export const isOnMachine = (path: string): boolean => {
  const parts = path.split('/');
  const [first, second] = parts;

  return parts.some((part) => GENERATED_DIRS.includes(part)) || (first === FEEGA_DIR && second !== undefined && placeOfName(second) === Place.Machine);
};

export const pathspecList = (): string[] => [...GENERATED_DIRS.flatMap((dir) => [`:(exclude)**/${dir}`, `:(exclude)${dir}`]), ...FEEGA_ON_MACHINE.map((name) => `:(exclude)${FEEGA_DIR}/${name}`)];

export const pathspecExcludes = (): string => pathspecList().map((spec) => `'${spec}'`).join(' ');

export const findPrunes = (root: string): string =>
  [...GENERATED_DIRS.map((dir) => `-name '${dir}'`), ...FEEGA_ON_MACHINE.map((name) => `-path '${root}/${FEEGA_DIR}/${name}'`)].join(' -o ');
