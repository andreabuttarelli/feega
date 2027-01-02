const SAYS: Record<string, string> = {
  feega_point: 'point at an element on the page',
  feega_screenshot: 'look at the page',
  feega_context: 'read what you selected in the editor',
  feega_changes: 'read the edits made in the editor',
  feega_check: 'check the running page',
  feega_design: 'read the design of the project',
  feega_skill_read: 'read a skill',
  feega_git: 'use git on the project',
  feega_team: 'talk to another agent',
  feega_swarm: 'test the pages with simulated visitors',
  feega_review: 'review a change',
  feega_worktree: 'open a worktree of another project',
  feega_delegate: 'start a background agent',
  feega_app_tools: 'use a connected app',
  feega_variant: 'change a design variant',
  feega_view: 'change a data view',
  feega_props: 'change the props of a component',
  feega_boards: 'change a board',
  feega_prototype: 'show a few directions',
  feega_nav: 'change the editor navigation',
  feega_session: 'change the editing session',
  feega_edit: 'change where your edits go',
  feega_tokens: 'replace raw values with design tokens',
  feega_deploy: 'change the deploy script',
  feega_flow_save: 'save a flow',
  feega_memory: 'use its memory',
  feega_telegram: 'message you on Telegram',
  feega_outbox: 'write a message for you to approve',
  feega_inbox: 'put a request in your inbox',
  feega_inbox_post: 'put a request in your inbox'
};

const FEEGA_NAME = /(?<![a-z])feega(_[a-z]+)+/;
const PREFIX = 'feega_';

export const toolWords = (title: string): string => {
  const name = title.match(FEEGA_NAME)?.[0];
  if (name === undefined) {
    return title;
  }

  return SAYS[name] ?? `Use Feega: ${name.slice(PREFIX.length).replace(/_/g, ' ')}`;
};
