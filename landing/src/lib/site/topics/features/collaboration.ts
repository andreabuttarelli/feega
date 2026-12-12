import { figure, type Topic } from '../topic';
import { FEEGA_SOURCE, MARKETPLACE } from '../shared';
import { DOCS_CMS, DOCS_LIVE, DOCS_ROLES, FEATURES_CHECKED } from './shared';

const IMG = '/img/features';

export const COLLABORATION: Topic = {
  title: 'Real-time collaboration on your real code, live | Feega',
  description: 'Design with your team in the running app. See who is here, what they selected, who holds an element, and review every edit as a diff in your repo.',
  heading: 'Design with your team on the real code, live',
  hook: 'Everyone sees the same page, each person has a colour, and every edit is a diff in the repo.',
  short:
    'Realtime collaboration in Feega means people edit the same running app together: each person gets a colour and a name on the element they select, a circle next to Share shows who is here, and the host applies every edit to the files in order. There is one copy of the code and one history.',
  cover: figure(`${IMG}/collab-people.webp`, 'The Who is here list of a Feega live session: Sara as editor with the options Make viewer and Remove, Luca as viewer with Make editor and Remove, above a Stop sharing button', { width: 730, height: 630 }),
  sections: [
    {
      heading: 'What realtime collaboration is here',
      html: `<p>Most collaborative design tools keep the design in their own file and the code somewhere else. Feega goes the other way. The thing everyone edits is the running app, and the edits are written into the project on one person's machine, the host. A teammate does not get a copy to merge later. They change the same files, live, and the host's editor applies their edits one at a time.</p>
<p>The session starts with <a href="/features/live-share">live share</a>. This page is about what happens once more than one person is in it.</p>`
    },
    {
      heading: 'Presence: who is here and where',
      html: `<p>Everyone in the session appears as a circle next to the Share button, up to two and then a +N. A circle shows the person's profile picture or their initials on a colour. Hover it for the name and the role, and Guest for someone outside your team. Click one and your editor goes where that person is: the same page or the same component opened on its own, their screen size and theme, and the element they selected. Nothing keeps following afterwards, so click again to catch up.</p>
<p>On the page, each person's selected element is outlined in their colour with their name, and their pointer is drawn on the preview. You see guests this way in the editor, and guests see you and each other. Your own circle is always there, even when you work alone, with a plus next to it that opens the Share menu, which is how you invite someone.</p>`,
      figure: figure(`${IMG}/collab-bar.webp`, 'The right end of the Feega top bar: two circles with initials for people in the session, a plus button to invite, and the Share button', { width: 680, height: 120 })
    },
    {
      heading: 'Who edits what',
      html: `<p>Two people can edit different elements at the same time. If a second person starts editing an element someone else is on, they are told who holds it and their edit is refused until the first person moves on. This is a lock on the element, so nobody sees half of an edit overwritten by another.</p>
<p>Edits arrive at the host's editor over the connection and are applied in the order they come, the way your own edits are. An edit that may change more than the one element is not applied alone. That covers a rule in a global stylesheet and a class that comes from props. It waits in the host's editor with the guest's name and the diff. Apply writes it and Cancel drops it. The guest sees that it is waiting and cannot approve their own edit.</p>
<p>The same idea shows up in CMS mode. On a team site, drafts are shared. Drafts saved by teammates in Studio, the Chrome extension or another editor appear within a few seconds, with who made them.</p>`
    },
    {
      heading: 'Roles, comments and review',
      html: `<p>In a session, members of your team are editors. Guests and signed-in people from outside the team are viewers who can only look. You can promote a signed-in person in Who is here, and a guest always stays a viewer.</p>
<p>On the team, there are four roles. Admins run the team and billing. Developers use the whole editor. Content editors edit content in Studio. Viewers look and comment. Admins invite people by email at oh.feega.app and change roles later. Content editors and viewers are free and unlimited, and only admins and developers take a paid seat.</p>
<p>Anyone who signs in sees a Comments tab. Select an element and press C to leave a comment on it, and the author's name shows at once for everyone. The host can publish review rounds that record the edits in Changes. Reviewers open the link after the session and choose Approve or Request changes, with an optional note. Only the host can resolve comments or publish a round.</p>`
    },
    {
      heading: 'Review and undo: one history',
      html: `<p>Every applied guest edit is listed in Changes with the name of the person who made it. Revert undoes it like any of your own edits. Because the edits are changes to files, git sees ordinary diffs, and your usual tools work: review, commit, branch.</p>
<p>If the host goes offline, guests see that instead of the app. When the session is over, they see a snapshot of the page, read only, with the comments and review rounds.</p>`
    },
    {
      heading: 'What it needs and what it costs',
      html: `<p>Collaboration is part of Team, €15 per editor a month, or €12 on the annual plan, checked on 12 December 2026 on the <a href="/pricing">pricing page</a>. Every editor needs a seat, and viewers are free. The pricing page says that for a limited time live links and real-time collaboration are free for every team. The editor on its own is free and needs no account.</p>`
    },
    {
      heading: 'Where it stops',
      html: `<p><strong>It is not a design canvas.</strong> There is no shared file of frames. People edit the running app, which is what makes the result real code, and also means that someone has to host it.</p>
<p><strong>The host's machine is the source.</strong> If the host's editor closes, editing stops. Guest edits are applied by the host, in order, and not merged offline.</p>
<p><strong>One person per element at a time.</strong> Two people cannot type into the same element together. Presence shows pointers and selections, not live text cursors.</p>
<p><strong>The session is capped.</strong> Ten people at a time, at most seven of them guests.</p>`
    }
  ],
  checked: FEATURES_CHECKED,
  howChecked: `<p>We make Feega, so read this as our own description. On 12 December 2026 we read the Collaborate live and team roles docs, the avatar and Share menu changes in the editor source, the relay's visitor limits, and the pricing data. We did not run a session with ten people, so the cap is quoted from the code and not from a load test. We did not compare latency with other tools.</p>`,
  tryIt: [
    'Install Feega, or run npx feega in your project folder, and sign in.',
    'Press Share and start a live link, with Collaborators only if you want to keep it to your team.',
    'Open the link on a second computer or in a private window, select a heading and watch the outline appear with a name.',
    'Open Changes on the host and revert the guest edit.'
  ],
  mistakes: [
    { q: 'Expecting guests to edit.', a: 'Guests join as viewers. Invite people to your team, or promote a signed-in visitor in Who is here.' },
    { q: 'Editing the same element at the same time.', a: 'The second person is refused and told who holds it. Split the page between you.' },
    { q: 'Expecting a global style edit to apply at once.', a: 'It waits for the host to press Apply, because it can change more than one element.' },
    { q: 'Forgetting that the host applies everything.', a: 'Keep the host editor open and on the right branch until the session ends.' }
  ],
  questions: [
    { q: 'Is this like Figma multiplayer?', a: 'It shares presence and selection in a similar way, but the shared object is your running app and its files, not a design file.' },
    { q: 'Where do the edits go?', a: 'Into your project files on the host machine, where Changes lists them with the name of the author.' },
    { q: 'Can clients join?', a: 'Yes, as viewers through a link, or as content editors in Studio on a live site.' },
    { q: 'What does it cost?', a: 'Editors take a Team seat. Viewers and content editors are free, and for a limited time live links are free for every team.' }
  ],
  sources: [FEEGA_SOURCE, MARKETPLACE, DOCS_LIVE, DOCS_ROLES, DOCS_CMS, { label: 'Feega pricing', href: 'https://www.feega.app/pricing' }],
  readNext: ['/features/live-share', '/features/git-based-cms', '/alternatives/ngrok-and-vs-code-live-share', '/alternatives/figma', '/pricing', '/download']
};
