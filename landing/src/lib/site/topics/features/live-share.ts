import { figure, type Topic } from '../topic';
import { FEEGA_SOURCE, MARKETPLACE } from '../shared';
import { DOCS_LIVE, DOCS_MCP, FEATURES_CHECKED } from './shared';

const IMG = '/img/features';

export const LIVE_SHARE: Topic = {
  title: 'Share localhost for design review with a live link | Feega',
  description: 'Send a link to the app running on your computer. Teammates and clients open it, review and edit, and a remote agent can join. Limits and costs stated.',
  heading: 'Share your running local app with a live link',
  hook: 'Press Share, send the link, and people open the app that runs on your machine.',
  short:
    'Live share puts the app running on your computer behind a link, so people open it in a browser, see the same page and, if you let them, edit it from the same right bar. A relay passes the traffic, your files stay on your machine, and it works while your editor is open and needs a signed-in team.',
  cover: figure(`${IMG}/share-start.webp`, 'The Feega Share popover with the title Design together, live, two named cursors on a selected Pricing element, and a Share live link button', { width: 1080, height: 720 }),
  sections: [
    {
      heading: 'What live share does',
      html: `<p>You are working on a local app. The dev server is on <code>localhost</code>, so nobody else can see it. The usual fixes are a deploy to a preview URL, a screen share, or a tunnel. Live share is a fourth one, built into the editor.</p>
<p>Click Share in the editor header, name the project, choose who can open the link and press Start live link. Feega connects your editor to a relay and gives you a link. Whoever opens it sees your app, the one running on your computer, in their browser. The link works with every app Feega supports, because it shows the running page and not a build.</p>
<p>The popover shows the link with a button to open it and one to copy it, a QR code to scan with a phone, who can open it, when it ends and a Who is here list. Stop sharing ends the session. Opening the popover again while the session is live shows the same link, so nothing starts twice. Sharing works from the extension and from <code>npx feega</code>.</p>`,
      figure: figure(`${IMG}/share-link.webp`, 'The Feega Share popover while live: a link, a QR code, who can open it, when it ends, and a Who is here list with Sara as editor and Luca as viewer', { width: 1080, height: 720 })
    },
    {
      heading: 'How a link reaches your machine',
      html: `<p>The app does not move. Your editor opens an outbound connection to the Feega relay and keeps it open. A visitor's requests go to the relay, the relay hands them to your editor through that connection, and your dev server answers. Nothing is deployed and no port is opened on your router.</p>
<p>Because the relay sits in the middle, it can enforce rules a plain tunnel does not. Secret files are not served: <code>.env</code> files, <code>.git</code>, <code>.ssh</code>, <code>.aws</code> and key files such as <code>*.pem</code> are refused for reading and writing. The paths dev servers use to open a file in your editor are refused. Remote images are not proxied. Requests have size limits, and each session has a message rate limit.</p>
<p>The session is capped at ten people at a time, and at most seven of them can be guests, which leaves seats for team members. If your editor stops answering for three minutes, visitors see the last snapshot of the page and a note that the host is offline.</p>`
    },
    {
      heading: 'Who can open the link and what they can do',
      html: `<p>Two kinds of link exist. Anyone with the link lets visitors sign in for free, or continue as a guest with Not now. Collaborators only admits members of your team, who must sign in, with no guest option. Anyone else sees that the link is for collaborators only.</p>
<p>Members of your team who open a link are editors. Guests, and signed-in people from outside your team, are viewers, and the relay lets a viewer send only read requests to the app. In Who is here you can make a signed-in person an editor or a viewer, or remove them. A guest always stays a viewer.</p>
<p>Editors change the page from the same right bar you use. Their edits reach your editor and are applied one at a time in the order they arrive, the same way yours are. Two people can edit different elements at once. If someone starts on an element another person is editing, they are told who holds it. An edit that may change more than the element, such as a rule in a global stylesheet, waits for you to press Apply and shows the diff with the guest's name. Every applied edit appears in Changes with who made it, and Revert undoes it.</p>
<p>Anyone who signs in can leave comments on elements. You can publish review rounds, and reviewers approve or request changes when the session is over. After it ends, visitors see a read-only snapshot with the comments and rounds.</p>`
    },
    {
      heading: 'Letting a remote agent in',
      html: `<p>The same relay serves agents. Add the Feega connector to Claude, in the apps or in Claude Code, and Claude can ask your open session for the selected element, the list of changes and a screenshot, read files, and write files. Writing needs the developer role, a Feega account connected to GitHub that can push to the repository, and a session that reports the same repository as the project. Without those, the edit goes to GitHub instead and Claude is told so.</p>
<p>When Claude writes in your session, the editor shows that Claude changed a file, with an Undo button, and the edit sits in Changes. Claude cannot write outside the project folder, and it cannot touch the protected files above. If you edit a file after Claude read it, your version wins and Claude reads again. A local agent can use the <code>feega_session share</code> tool to start a link for you.</p>
<p>This is the part that is easy to over read, so to be exact: the agent runs in Claude's apps, not in Feega, and uses your own Claude plan. Feega adds no AI cost.</p>`
    },
    {
      heading: 'What it needs and what it costs',
      html: `<p>The editor is free and works without an account. Starting a link needs a signed-in team with a seat. Signed out, Share asks you to sign in. Signed in with no seat, it says Live share is part of Feega Cloud and offers an upgrade.</p>
<p>Pro is €15 per editor a month, or €12 on the annual plan, checked on 12 December 2026 on the <a href="/pricing">pricing page</a>. Every editor who shares needs a seat, and viewers are free. The pricing page and the docs say that for a limited time live links and real-time collaboration are free for every team. A link that is already running when a subscription ends keeps running until it ends.</p>
<p>A session ends when you stop sharing, after 30 minutes with nobody in it, or at its time limit.</p>`
    },
    {
      heading: 'Where it stops',
      html: `<p><strong>Your computer has to be on.</strong> The app runs on your machine and the editor has to stay open. There is no always-on URL here, and for that you deploy a preview. Feega Cloud is a separate product that runs the app in the browser, in beta, for some apps.</p>
<p><strong>It is not a general tunnel.</strong> It shares the app Feega is editing, with the editor around it. It will not expose a database port or an arbitrary service.</p>
<p><strong>Viewers cannot change the app.</strong> Their requests are read only, so a form that posts data will not work for them.</p>
<p><strong>Not for secrets.</strong> The protected paths are blocked, but your running app is on the internet for the people you invite. Do not share an app that shows private data to people who should not see it.</p>`
    }
  ],
  checked: FEATURES_CHECKED,
  howChecked: `<p>We make Feega, so read this as our own description. On 12 December 2026 we read the Collaborate live and remote connector docs, the relay's limits and request guards in the source, the share protocol's rules for what an agent may ask, and the pricing data. We did not measure latency or bandwidth, so this page makes no speed claim. We did not test the relay against other tunnels, and the comparison page says what we read about them.</p>`,
  tryIt: [
    'Install Feega, or run npx feega in your project folder, and open the app.',
    'Sign in when the Share popover asks you to, then press Share and Start live link.',
    'Open the link in a private window and make an edit as a second person.',
    'Press Stop sharing and open the link again to see the snapshot.'
  ],
  mistakes: [
    { q: 'Closing the laptop and expecting the link to stay up.', a: 'The app runs on your computer. After three minutes without a signal the link shows the last snapshot.' },
    { q: 'Sharing with Anyone with the link and expecting everyone to edit.', a: 'Outsiders join as viewers. Only your team members are editors, or people you promote in Who is here.' },
    { q: 'Sending the link before the app compiles.', a: 'Wait until the preview shows the page, so the first visitor does not see a loader.' },
    { q: 'Expecting a viewer to submit a form.', a: 'Viewers send read requests only. Use a team member account to test forms.' }
  ],
  questions: [
    { q: 'Do my files leave my computer?', a: 'Visitors get what your dev server serves, through the relay. Secret files, git data and keys are refused. Source files are only read or written by people with the right role.' },
    { q: 'How many people can join?', a: 'Ten at a time, and at most seven of them guests.' },
    { q: 'Can I use it with ngrok or Live Share instead?', a: 'Those are different tools with different jobs. The comparison page lists what each covers.' },
    { q: 'Is it free?', a: 'The editor is free. Links need a team seat, and for a limited time they are free for every team.' }
  ],
  sources: [FEEGA_SOURCE, MARKETPLACE, DOCS_LIVE, DOCS_MCP, { label: 'Feega pricing', href: 'https://www.feega.app/pricing' }],
  readNext: ['/features/realtime-collaboration', '/features/git-based-cms', '/alternatives/ngrok-and-vs-code-live-share', '/pricing', '/integrations/vscode', '/download']
};
