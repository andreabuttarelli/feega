export enum Access {
  Read = 'read',
  Change = 'change'
}

export enum LeanTool {
  Help = 'feega_help',
  Read = 'feega_read',
  Ui = 'feega_ui',
  Write = 'feega_write',
  Remember = 'feega_remember',
  Helpers = 'feega_helpers',
  Delete = 'feega_delete',
  Outward = 'feega_outward'
}

export enum ActionRisk {
  Show = 'show',
  Read = 'read',
  Edit = 'edit',
  Run = 'run',
  Network = 'network',
  Memory = 'memory',
  Send = 'send'
}

export type Action = {
  tool: string;
  hint: string;
  renames?: Record<string, string>;
  access?: Access;
  lean?: LeanTool;
  risk?: ActionRisk;
};

export type Family = { name: string; summary: string; actions: Record<string, Action> };

export type Standalone = {
  tool: string;
  action: string;
  access?: Access;
  lean?: LeanTool;
  risk?: ActionRisk;
};

export type LeanEntry = {
  key: string;
  family: string;
  action: string;
  tool: string;
  access: Access;
  lean: LeanTool;
  risk: ActionRisk;
  renames?: Record<string, string>;
  hint?: string;
};

export const FAMILY_PREFIX = 'feega_';
export const LEAN_TOOLS_ENV = 'FEEGA_LEAN_TOOLS';

const DEFAULT_RISK: Record<LeanTool, ActionRisk> = {
  [LeanTool.Help]: ActionRisk.Show,
  [LeanTool.Ui]: ActionRisk.Show,
  [LeanTool.Read]: ActionRisk.Read,
  [LeanTool.Write]: ActionRisk.Edit,
  [LeanTool.Remember]: ActionRisk.Memory,
  [LeanTool.Helpers]: ActionRisk.Run,
  [LeanTool.Delete]: ActionRisk.Run,
  [LeanTool.Outward]: ActionRisk.Send
};

export const stripPrefix = (name: string): string => (name.startsWith(FAMILY_PREFIX) ? name.slice(FAMILY_PREFIX.length) : name);

export const actionKey = (family: string, action: string): string => `${stripPrefix(family)}.${action}`;

export const accessOf = (spec: { access?: Access }): Access => spec.access ?? Access.Change;

export const leanOf = (spec: { access?: Access; lean?: LeanTool }): LeanTool => spec.lean ?? (accessOf(spec) === Access.Read ? LeanTool.Read : LeanTool.Write);

export const riskOf = (spec: { access?: Access; lean?: LeanTool; risk?: ActionRisk }): ActionRisk => spec.risk ?? DEFAULT_RISK[leanOf(spec)];

export const STANDALONE: Standalone[] = [
  { tool: 'feega_point', action: 'point', lean: LeanTool.Ui },
  { tool: 'feega_show', action: 'show', lean: LeanTool.Ui },
  { tool: 'feega_top_bar', action: 'top_bar', lean: LeanTool.Ui },
  { tool: 'feega_changes', action: 'changes', access: Access.Read, risk: ActionRisk.Show },
  { tool: 'feega_skill_read', action: 'skill_read', access: Access.Read, risk: ActionRisk.Show },
  { tool: 'feega_flow_save', action: 'flow_save', access: Access.Change },
  { tool: 'feega_template_start', action: 'template_start', access: Access.Change },
  { tool: 'feega_other_projects', action: 'other_projects', access: Access.Read, risk: ActionRisk.Show },
  { tool: 'feega_worktree', action: 'worktree', access: Access.Change, lean: LeanTool.Helpers },
  { tool: 'feega_delegate', action: 'delegate', access: Access.Change, lean: LeanTool.Helpers },
  { tool: 'feega_never_suggest', action: 'never_suggest', access: Access.Change, lean: LeanTool.Remember }
];

const CONFIRMS = 'The user confirms in the Feega branch menu; the call waits up to five minutes and returns outcome cancelled when declined.';

export const FAMILIES: Family[] = [
  {
    name: 'feega_context',
    summary: 'What the user has in the running Feega editor. Needs Feega open in this project; no sign-in.',
    actions: {
      context: { tool: 'feega_context', access: Access.Read, risk: ActionRisk.Show, hint: 'the composer block: selected elements with source, selector, component, and the view (page, width, breakpoint, theme, state); answers with nothing selected' },
      selection: { tool: 'feega_selection', access: Access.Read, risk: ActionRisk.Show, hint: 'the selected element: source file, line, selector, component, view; same text as Copy for agent' },
      where: { tool: 'feega_where', access: Access.Read, risk: ActionRisk.Show, hint: 'live mode (design, flows, boards, design-system, data, cms, personas, changes) and what it has open; call it mid-task to check the user has not moved' }
    }
  },
  {
    name: 'feega_screenshot',
    summary: 'See the page the user looks at. Needs Feega open in this project; no sign-in.',
    actions: {
      screenshot: { tool: 'feega_screenshot', access: Access.Read, risk: ActionRisk.Show, hint: 'image of the tab; selection true crops to the selected element; canvas flows or page draws the Flows map or the page device frames off screen without moving the user camera, focus frames a route, flow id or device' },
      look: { tool: 'feega_look', access: Access.Read, risk: ActionRisk.Show, hint: 'a page as a visitor sees it at a device width: screenshot plus an outline (role, text, size, position, colours, font, source file:line, low contrast flagged); variant looks at a design variant; use after every edit on desktop and phone' }
    }
  },
  {
    name: 'feega_git',
    summary: 'Git of the project in the running Feega editor. Needs Feega open in this project. Switching branch or commit needs a clean tree and never stashes, resets or discards: a dirty tree returns outcome dirty.',
    actions: {
      status: { tool: 'feega_git_status', access: Access.Read, hint: 'branch (short hash when detached), count of uncommitted files, clean or not' },
      branches: { tool: 'feega_git_branches', access: Access.Read, hint: 'local branches, most recent first' },
      branch_create: { tool: 'feega_git_branch_create', risk: ActionRisk.Run, hint: 'new branch from HEAD, switched to; needs name' },
      switch: { tool: 'feega_git_switch', risk: ActionRisk.Run, hint: 'switch to an existing branch; needs name' },
      commits: { tool: 'feega_git_commits', access: Access.Read, hint: 'last 20 commits of the branch' },
      checkout_commit: { tool: 'feega_git_checkout_commit', risk: ActionRisk.Run, hint: 'detached checkout; needs sha from commits' },
      sync: { tool: 'feega_git_sync', access: Access.Read, hint: 'commits behind and ahead of the remote, from the quiet background fetch' },
      update: { tool: 'feega_git_update', risk: ActionRisk.Run, hint: 'fast-forward or rebase onto the remote; a conflict aborts and fails with the reason; never pushes' },
      pr: { tool: 'feega_git_pr', access: Access.Read, risk: ActionRisk.Network, hint: 'conflicts of the branch pull request with its base: state and conflicting files' },
      worktrees: { tool: 'feega_git_worktrees', access: Access.Read, hint: 'worktrees: path, branch, which one the editor is in' },
      worktree_open: { tool: 'feega_git_worktree_open', risk: ActionRisk.Run, hint: 'open a worktree in Feega; needs path from worktrees' }
    }
  },
  {
    name: 'feega_variant',
    summary: 'Design variants: named file overrides under .feega/variants, to explore an alternative without touching the real files. The user sees one next to the base in Feega. Local until shared.',
    actions: {
      create: { tool: 'feega_variant_create', hint: 'start one; needs name, optional route and shared' },
      write: { tool: 'feega_variant_write', hint: 'full new contents of a project file into a variant; needs id, file, content' },
      list: { tool: 'feega_variant_list', access: Access.Read, hint: 'variants with the files each overrides' },
      apply: { tool: 'feega_variant_apply', hint: 'write its files into the project as one change, then delete it; refuses when a file changed since' },
      discard: { tool: 'feega_variant_discard', lean: LeanTool.Delete, hint: 'delete a variant; real files untouched' },
      share: { tool: 'feega_variant_share', hint: 'share through git with the team (shared true, default) or keep local' },
      to_page: { tool: 'feega_variant_to_page', hint: 'save as a new page route and delete the variant; refuses when the route exists or a file changed since' },
      proposal_create: { tool: 'feega_proposal_create', hint: 'offer a finished variant in the Feega Proposals inbox, nothing applies until the user accepts; needs agent, line (what changed and why) and variant, or goal to propose a project goal; pass changes (file, line, title) to name each change the user can keep or remove' },
      proposal_list: { tool: 'feega_proposal_list', access: Access.Read, hint: 'proposals and their state' },
      signals_pending: { tool: 'feega_signals_pending', access: Access.Read, hint: 'signals no agent picked up yet (new commit, route missing from Flows, idle session, stale DESIGN.md) with fingerprint' }
    }
  },
  {
    name: 'feega_prototype',
    summary: 'Prototypes: several live directions of a page or a section side by side, next to the page as it is now. The user compares them, chooses one, mixes them and brings the choice into the project with undo. Use it whenever the user asks for ideas, options or a prototype.',
    actions: {
      start: { tool: 'feega_prototype_start', hint: 'open one; needs title, and route for an existing page, shown live as Now' },
      add: { tool: 'feega_prototype_add', hint: 'an empty direction, seen at once; needs prototype, name, idea. Add them all before you write. Optional kind frame with w and h for something with no page yet' },
      write: { tool: 'feega_prototype_write', hint: 'draw it; needs prototype, direction, content, and file for a page (full contents, once per file)' },
      ready: { tool: 'feega_prototype_ready', hint: 'finished: the user can bring it in; needs prototype and direction' },
      broken: { tool: 'feega_prototype_broken', hint: 'it could not be drawn; needs prototype, direction and reason' },
      list: { tool: 'feega_prototype_list', hint: 'every direction with its state, files and the decision of the user; read the files of two to mix them' }
    }
  },
  {
    name: 'feega_view',
    summary: 'Views: tabs of cards (numbers, charts, tables, lists, markdown reports and small interactive pages) that open beside the page in Feega, drawn from the collections and the json or csv files of the project. They are files in .feega/views, so no editor is needed, and they show live. Never put code or a secret in a view. A bad spec is rejected with the reason.',
    actions: {
      list: { tool: 'feega_view_list', access: Access.Read, hint: 'the views of the project, with the number of blocks and any problem' },
      get: { tool: 'feega_view_get', access: Access.Read, hint: 'the spec of one view; needs id' },
      create: { tool: 'feega_view_create', hint: 'make a view; needs id and view with title and blocks of kind metric, chart, table, list or markdown' },
      update: { tool: 'feega_view_update', hint: 'replace the spec of a view; needs id and the full view' },
      card_update: { tool: 'feega_view_card_update', hint: 'change one card without rewriting the rest; needs id, at (card number from 0) and patch' },
      card_add: { tool: 'feega_view_card_add', hint: 'add one card, block kind metric, chart, table, list, markdown or interactive; needs id and card' },
      card_move: { tool: 'feega_view_card_move', hint: 'put a card in another place; needs id, from, to' },
      card_delete: { tool: 'feega_view_card_delete', lean: LeanTool.Delete, hint: 'remove one card; needs id and at' },
      versions: { tool: 'feega_view_versions', access: Access.Read, hint: 'earlier versions of a view; needs id' },
      revert: { tool: 'feega_view_revert', hint: 'go back to a version; needs id and version' },
      check: { tool: 'feega_view_check', access: Access.Read, hint: 'what is wrong before it shows: missing files, env NAMES a source needs, scripts that fail; needs id' },
      screenshot: { tool: 'feega_view_screenshot', access: Access.Read, risk: ActionRisk.Show, hint: 'a picture of the view in its tab; needs id' },
      delete: { tool: 'feega_view_delete', lean: LeanTool.Delete, hint: 'delete a view; needs id' }
    }
  },
  {
    name: 'feega_nav',
    summary: 'The navigation of the Feega editor, one file .feega/nav.json: pin views, tables and pages to the sidebar rail, order the views of the Data mode, order and group the pages. Changes show live and the user can undo them by hand. A bad change is rejected with the reason.',
    actions: {
      get: { tool: 'feega_nav_get', access: Access.Read, hint: 'the manifest, with the entries ignored and why; read before you change it' },
      pin: { tool: 'feega_nav_pin', hint: 'pin a view, table or page to the rail; needs kind, id, label and icon from a fixed set' },
      unpin: { tool: 'feega_nav_unpin', hint: 'remove a pin; needs kind and id' },
      move_pin: { tool: 'feega_nav_move_pin', hint: 'move a pin to a place in the rail; needs kind, id, position' },
      reorder_views: { tool: 'feega_nav_reorder_views', hint: 'order of the Data mode views; needs ids' },
      reorder_pages: { tool: 'feega_nav_reorder_pages', hint: 'order of the pages; needs routes' },
      group_pages: { tool: 'feega_nav_group_pages', hint: 'group pages under titles; needs groups of title and routes' }
    }
  },
  {
    name: 'feega_routines',
    summary: 'Routines: an agent that starts on a schedule, a signal, a webhook or a GitHub event, as a file in .feega/routines that the Routines panel shows. Made from a sentence, always off until the person switches it on, and every run asks first with a token estimate. No editor needed except for try.',
    actions: {
      list: { tool: 'feega_routine_list', access: Access.Read, hint: 'routines with on or off, trigger, agent and next run, and the files that cannot be read' },
      create: { tool: 'feega_routine_create', hint: 'make one, off; needs name, agent (from feega_team), prompt and trigger (kind cron with a five field schedule, signal, webhook, github with event); answer with the one line it returns' },
      update: { tool: 'feega_routine_update', hint: 'change name, agent, prompt, trigger, scope or limits; needs id; never switches it on' },
      apps: { tool: 'feega_routine_apps', access: Access.Read, hint: 'connected apps and their events for a trigger of kind app; says when app events are not switched on' },
      try: { tool: 'feega_routine_try', hint: 'leave the question with a token estimate as if it fired; nothing runs before the person says yes; needs id and Feega open' },
      remove: { tool: 'feega_routine_remove', lean: LeanTool.Delete, hint: 'delete a routine and its history; needs id' }
    }
  },
  {
    name: 'feega_swarm',
    summary: 'Test with agents: personas run on the real pages and you decide each turn. Rules are in the server instructions.',
    actions: {
      start: { tool: 'feega_swarm_start', lean: LeanTool.Helpers, hint: 'launch a run with personas (goal, name, device, start route) or saved slugs; pilot agent (default) or demo; needs Flows open' },
      next: { tool: 'feega_swarm_next', lean: LeanTool.Helpers, hint: 'the next persona turn: persona, step, screenshot, elements with ref, url' },
      act: { tool: 'feega_swarm_act', lean: LeanTool.Helpers, hint: 'answer a turn: kind click, type, scroll, go, note or done with the fields it needs; mood and verdict optional' },
      report: { tool: 'feega_swarm_report', access: Access.Read, hint: 'markdown report of the finished run' },
      stop: { tool: 'feega_swarm_stop', lean: LeanTool.Helpers, hint: 'stop the run' }
    }
  },
  {
    name: 'feega_review',
    summary: 'Review of a change: the Cloud review of a shared session, a link to open it, and persona notes.',
    actions: {
      review: { tool: 'feega_review', access: Access.Read, risk: ActionRisk.Network, hint: 'latest round of a shared session: status, verdicts, unresolved comments' },
      link: { tool: 'feega_review_link', access: Access.Read, hint: 'link opening this change in Feega Cloud: live (connect room) or branch (pushed; warning says what to push)' },
      note: { tool: 'feega_review_note', hint: 'store a persona note (route, persona, text) or update one (id with status or text)' },
      screen: { tool: 'feega_review_screen', access: Access.Read, risk: ActionRisk.Show, hint: 'review a screen as a saved persona: look at its device, profile, open notes; needs route, persona' },
      comments: { tool: 'feega_comments', access: Access.Read, risk: ActionRisk.Network, hint: 'comments on a shared session with file:line, selector, author' },
      resolve: { tool: 'feega_resolve', lean: LeanTool.Outward, hint: 'mark a comment resolved; needs commentId, optional note' }
    }
  },
  {
    name: 'feega_session',
    summary: 'The editing session and live sharing. Sharing needs sign-in.',
    actions: {
      session: { tool: 'feega_session', access: Access.Read, hint: 'where the user edits: local or a Cloud room, with repo, branch, folder, people. Edit the files in the project folder in both' },
      apply: { tool: 'feega_session_apply', hint: 'commit the session changes onto the user branch as one commit' },
      discard: { tool: 'feega_session_discard', lean: LeanTool.Delete, hint: `discard every change of the session. ${CONFIRMS}` },
      snapshot: { tool: 'feega_snapshot', lean: LeanTool.Outward, hint: 'permanent named snapshot of a shared session; needs sessionId, name' },
      stop: { tool: 'feega_stop', lean: LeanTool.Outward, hint: 'stop sharing; visitors get a read-only snapshot; needs sessionId' },
      share: { tool: 'feega_share', lean: LeanTool.Outward, hint: 'share the running editor as a live link teammates open and comment on; starts the editor if none runs; every editor needs a Cloud seat, viewers are free' }
    }
  },
  {
    name: 'feega_edit',
    summary: `Where the user hand edits go, like the branch menu. Needs Feega open in this project. merge, open_pr and discard_worktree: ${CONFIRMS}`,
    actions: {
      state: { tool: 'feega_edit_state', access: Access.Read, hint: 'branch, destination, worktree branch and base, pull request url, pending changes, session state, last error' },
      set_destination: { tool: 'feega_edit_set_destination', hint: 'current-branch or worktree (new feega/edit-<id> branch); moves nothing already edited' },
      merge: { tool: 'feega_edit_merge', risk: ActionRisk.Run, hint: 'merge the worktree into its base and remove it; a conflict changes nothing' },
      open_pr: { tool: 'feega_edit_open_pr', lean: LeanTool.Outward, hint: 'push the worktree branch and open a pull request; needs the GitHub CLI' },
      discard_worktree: { tool: 'feega_edit_discard_worktree', lean: LeanTool.Delete, hint: 'delete the worktree and its branch with every edit in it' }
    }
  },
  {
    name: 'feega_boards',
    summary: 'Boards: free canvases of text, images, links, docs, graphic frames (posters and cards in the framework of the project: React, Svelte or Vue), shapes, connectors and components with their variants next to the app, saved as files in .feega/boards. They show live in Boards. Reading and writing need no editor; screenshot needs Feega open in this project.',
    actions: {
      list: { tool: 'feega_board_list', access: Access.Read, hint: 'every board with its items: id, kind, position, size, author, content' },
      read: { tool: 'feega_board_read', access: Access.Read, hint: 'one board with the content of each item; needs board' },
      start: { tool: 'feega_board_start', hint: 'the first board of a project, laid out by Feega from what you choose; needs title, name, mood, accent, posts, colours, font and components' },
      create: { tool: 'feega_board_create', hint: 'an empty board; needs title' },
      add: { tool: 'feega_board_item_add', hint: 'an item: needs board and kind (text, doc, link, image, frame, shape, connector, component) and content (for a frame the source in the framework of the project, see feega_board_list, sized by its width and height; for a shape or connector the item JSON, a connector end may name an item id), or file for an image; optional x, y, w, h, author, nextTo (ids of items to sit beside: lands to their right). A saved frame answers with measured facts (small, cut or low contrast text): fix them and save again' },
      add_view: { tool: 'feega_board_view_add', hint: 'an app view: the running app in a state; needs board and route; optional device (phone, tablet, laptop, desktop), scroll (pixels, or {text} to scroll to the element with that text), steps ({kind, name} clicked or typed in order), name, nextTo (ids to sit beside). The answer lists steps held back because they submit a form or delete' },
      update_view: { tool: 'feega_board_view_update', hint: 'change route, device, scroll, steps or name of an app view; needs board and id' },
      component_add: { tool: 'feega_board_component_add', hint: 'one component of the app on its own with variants side by side; needs board, file (the source file) and export; optional variants [{name, props}], width and height of its area in pixels (a side left out hugs the component). Variant props stay in the board file' },
      component_set: { tool: 'feega_board_component_set', hint: 'replace the variants of a component item or set its area (width, height, 0 hugs); needs board and id' },
      update: { tool: 'feega_board_item_update', hint: 'change content or position of an item; needs board and id. Saving frame content answers with measured facts' },
      remove: { tool: 'feega_board_item_remove', lean: LeanTool.Delete, hint: 'remove items and their files; needs board and ids' },
      screenshot: { tool: 'feega_board_screenshot', access: Access.Read, risk: ActionRisk.Show, hint: 'a picture of the board, or of one item with item, as the user sees it' }
    }
  },
  {
    name: 'feega_props',
    summary: 'The props of a component, set the way the Props section of the editor does. Needs Feega open in this project.',
    actions: {
      controls: { tool: 'feega_prop_controls', access: Access.Read, hint: 'the settable props of a component with kind, options, range, unit, item and field shapes and defaults; needs component' },
      set: { tool: 'feega_set_props', hint: 'set or reset props on one instance, validated per control, nothing written when a value is invalid; needs component and usage (file:line:col), then set and or remove' }
    }
  },
  {
    name: 'feega_plugin',
    summary: 'Build a tool for the person that shows in their Feega editor: a control in the right bar, a handle on the canvas, a menu entry or a command, written as a plugin in .feega/plugins/<name> so the team gets it with git. It runs in a sandbox with only the permissions the person approves in the editor. Start with guide.',
    actions: {
      guide: { tool: 'feega_plugin_guide', access: Access.Read, hint: 'the loop, the API, the permissions, the rules and two examples; read before the first write' },
      write: { tool: 'feega_plugin_write', hint: 'create a tool or a new version of it; needs name, manifest (name, permissions, contributions) and script; reloads in place' },
      read: { tool: 'feega_plugin_read', access: Access.Read, hint: 'manifest, script and version of a tool; needs name' },
      check: { tool: 'feega_plugin_check', access: Access.Read, hint: 'manifest, permissions in words and a dry run in the sandbox against a fake selection; fix what it lists; needs name' },
      status: { tool: 'feega_plugin_status', access: Access.Read, hint: 'running, waiting-for-approval, stopped; errors and console; needs name' },
      screenshot: { tool: 'feega_plugin_screenshot', access: Access.Read, risk: ActionRisk.Show, hint: 'the editor with the tool in place' },
      versions: { tool: 'feega_plugin_versions', access: Access.Read, hint: 'every version and which is current; needs name' },
      revert: { tool: 'feega_plugin_revert', hint: 'go back to an earlier version; needs name and to' },
      list: { tool: 'feega_plugin_list', access: Access.Read, hint: 'the tools of the project and their standing' }
    }
  },
  {
    name: 'feega_tokens',
    summary: 'Style drift: raw values equal to a token the project has. Reads the project folder. Linking goes through the editor (undo, Changes) when it is open, otherwise writes the files directly.',
    actions: {
      unlinked_colors: { tool: 'feega_unlinked_colors', access: Access.Read, hint: 'raw colours equal or nearly equal to a colour style, each with file:line and the replacement' },
      unlinked_text: { tool: 'feega_unlinked_text', access: Access.Read, hint: 'hand-written font sizes matching a text style, and one-offs repeated 3 or more times' },
      link_colors: { tool: 'feega_link_colors', hint: 'replace raw colours with their style; narrow with token, file, line; treatment except keeps one raw on purpose. Run unlinked_colors first', renames: { action: 'treatment' } },
      link_text: { tool: 'feega_link_text', hint: 'replace hand-written font sizes with their text style; same narrowing and treatment', renames: { action: 'treatment' } },
      unlinked_sizes: { tool: 'feega_unlinked_sizes', access: Access.Read, hint: 'hand-written spacing, radius, height and shadow values next to a step of the scale' },
      link_sizes: { tool: 'feega_link_sizes', hint: 'replace them with the step; same narrowing and treatment', renames: { action: 'treatment' } },
      detached_buttons: { tool: 'feega_detached_buttons', access: Access.Read, hint: 'raw buttons skipping the shared Button, with file:line and differences; replace them yourself' }
    }
  },
  {
    name: 'feega_deploy',
    summary: 'The deploy script of a target (production .feega/deploy.sh, staging .feega/deploy-staging.sh), run by the Publish panel in Feega. Do not run the deploy yourself.',
    actions: {
      get: { tool: 'feega_deploy_get', access: Access.Read, hint: 'the script, or null, with the guide to write one' },
      set: { tool: 'feega_deploy_set', lean: LeanTool.Outward, hint: 'save a sh script that builds, deploys and prints the live https address last; needs script' }
    }
  },
  {
    name: 'feega_app_tools',
    summary: 'Tools of the apps the team connected in Feega (Google Analytics, PostHog, Notion, Slack, Linear, Figma, GitHub and more). Needs sign-in.',
    actions: {
      find: { tool: 'feega_find_app_tools', access: Access.Read, risk: ActionRisk.Network, hint: 'search by query: slug, description and input schema of each' },
      run: { tool: 'feega_run_app_tool', lean: LeanTool.Outward, hint: 'run a found tool as the team; needs tool, arguments' }
    }
  },
  {
    name: 'feega_check',
    summary: 'Check a running page. Needs Feega open in this project.',
    actions: {
      check: { tool: 'feega_check', access: Access.Read, risk: ActionRisk.Show, hint: 'broken links, errors, failed requests, sideways scroll on a phone, clipped text, with file:line; without route every static route on phone; fix errors first' },
      score: { tool: 'feega_score', access: Access.Read, risk: ActionRisk.Show, hint: 'design score on desktop and phone, shown in the editor as Audit design: findings with selector, file:line, fix; run again after fixing; needs Chrome' },
      compare: { tool: 'feega_compare', access: Access.Read, risk: ActionRisk.Show, hint: 'base and a variant side by side as one image; needs variant; never apply it yourself' }
    }
  },
  {
    name: 'feega_design',
    summary: 'Design context and the improvement loop.',
    actions: {
      brief: { tool: 'feega_design_brief', access: Access.Read, risk: ActionRisk.Show, hint: 'tokens, type scale, breakpoints, themes and DESIGN.md: read before the first edit and reuse them; no editor needed' },
      loop: { tool: 'feega_design_loop', access: Access.Read, risk: ActionRisk.Show, hint: 'the steps to improve a page by looking at it' }
    }
  },
  {
    name: 'feega_team',
    summary: 'The agents of this project and the editors on this machine.',
    actions: {
      agents: { tool: 'feega_team', access: Access.Read, hint: 'slug, name, role and provider of each agent, and the chats in your group with their address; message one with feega_message_agent' },
      editors: { tool: 'feega_editors', access: Access.Read, hint: 'Feega editors running on this machine, with project and last use' },
      message: { tool: 'feega_message_agent', lean: LeanTool.Helpers, hint: 'message another agent by slug from agents, or a chat in your group by its address; with wait true returns its reply, otherwise the reply arrives later in your thread; only inside a Feega agent chat; no messaging yourself or back along the chain' }
    }
  },
  {
    name: 'feega_designs',
    summary: 'Bring a Figma, Penpot or Pencil file into the project. You decide what becomes a page, an update of a page, a board, a component or tokens: read, propose in a few lines, wait for the ok, then apply. Needs Feega open in this project.',
    actions: {
      outline: { tool: 'feega_designs_outline', access: Access.Read, risk: ActionRisk.Network, hint: 'all top level things with id, name, kind, size, contents; pencil without file lists the .pen files; start here' },
      tree: { tool: 'feega_designs_tree', access: Access.Read, risk: ActionRisk.Network, hint: 'layers of one item' },
      components: { tool: 'feega_designs_components', access: Access.Read, risk: ActionRisk.Network, hint: 'components and variants' },
      tokens: { tool: 'feega_designs_tokens', access: Access.Read, risk: ActionRisk.Network, hint: 'tokens with modes' },
      picture: { tool: 'feega_designs_picture', access: Access.Read, risk: ActionRisk.Network, hint: 'picture of one item, Figma only' },
      apply: { tool: 'feega_designs_apply', hint: 'write the agreed items and tokens in one undoable step; only after the person said ok' }
    }
  },
  {
    name: 'feega_penpot',
    summary: 'Read a Penpot file: boards, the shape tree of a board, design tokens. Reads only, never writes to Penpot. Uses PENPOT_TOKEN and PENPOT_URL from the .env of the project, or the token saved by Import from Penpot; no Feega sign-in, no editor needed.',
    actions: {
      file: { tool: 'feega_penpot_file', access: Access.Read, risk: ActionRisk.Network, hint: 'pages and boards with id and name; optional url, defaults to PENPOT_URL' },
      board: { tool: 'feega_penpot_board', access: Access.Read, risk: ActionRisk.Network, hint: 'shape tree of one board: type, box, layout, fills, strokes, radius, text, font, component; needs board id from file' },
      tokens: { tool: 'feega_penpot_tokens', access: Access.Read, risk: ActionRisk.Network, hint: 'design tokens as CSS variables with modes, as the import reads them' }
    }
  },
  {
    name: 'feega_memory',
    summary: 'Your memory across chats: notes in markdown files of the project, .feega/agents/<you>/MEMORY.md and the shared .feega/MEMORY.md. Both are shown to you at the start of a chat. Only inside a Feega agent chat. Notes the user wrote or edited are never changed. After you read the web, an email or an issue, the user approves each note first.',
    actions: {
      remember: { tool: 'feega_memory_remember', lean: LeanTool.Remember, hint: 'save one short note, at most 300 characters; needs text, optional scope agent (default) or shared' },
      update: { tool: 'feega_memory_update', lean: LeanTool.Remember, hint: 'rewrite a note you saved; needs match (some of its words, exactly one note) and text' },
      forget: { tool: 'feega_memory_forget', lean: LeanTool.Delete, risk: ActionRisk.Memory, hint: 'remove a note you saved; needs match' },
      list: { tool: 'feega_memory_list', access: Access.Read, hint: 'the notes of a scope as they are in the file now' },
      search: { tool: 'feega_memory_search', access: Access.Read, hint: 'search past chats of the project, archived ones included; each hit has the transcript file and line to read; needs query' }
    }
  },
  {
    name: 'feega_inbox',
    summary: 'Put a message in the Inbox of the user when you need a decision and they may not be looking at this chat. Their answer comes back to this chat. Not for progress reports. Only inside a Feega agent chat.',
    actions: {
      post: { tool: 'feega_inbox_post', hint: 'needs title (plain words, no tool names, paths or ids), body (short Markdown) and answers (1 to 3 short labels, the suggested one first; Later is always there); refused with the reason' }
    }
  },
  {
    name: 'feega_outbox',
    summary: 'Write an email for the user to approve in the Inbox. Nothing is sent: it waits there and goes out only when the user says yes. Only inside a Feega agent chat.',
    actions: {
      prepare: { tool: 'feega_outbox_prepare', hint: 'needs title (plain words, no tool names, paths or ids), to, subject and body; refused with the reason when the title is not plain or the address is wrong' }
    }
  },
  {
    name: 'feega_telegram',
    summary: 'Message the user on Telegram on your own initiative. Only inside a Feega agent chat. After you read the web, an email or an issue, the user approves each message first.',
    actions: {
      send: { tool: 'feega_telegram_send', lean: LeanTool.Outward, hint: 'plain text, at most 1000 characters, 10 an hour per agent and project; shows your name and the project with a button to this chat; needs text; says when Telegram is not connected' }
    }
  }
];

export function leanEntries(families: Family[] = FAMILIES, standalone: Standalone[] = STANDALONE): LeanEntry[] {
  const fromFamilies = families.flatMap((family) =>
    Object.entries(family.actions).map(([action, spec]) => ({
      key: actionKey(family.name, action),
      family: family.name,
      action,
      tool: spec.tool,
      access: accessOf(spec),
      lean: leanOf(spec),
      risk: riskOf(spec),
      ...(spec.renames && { renames: spec.renames }),
      hint: spec.hint
    }))
  );
  const fromStandalone = standalone.map((spec) => ({
    key: spec.action,
    family: spec.tool,
    action: spec.action,
    tool: spec.tool,
    access: accessOf(spec),
    lean: leanOf(spec),
    risk: riskOf(spec)
  }));

  return [...fromFamilies, ...fromStandalone];
}
