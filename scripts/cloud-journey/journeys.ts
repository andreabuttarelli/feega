export enum Need {
  Database = 'the local database with every migration',
  WebApp = 'the built web app on localhost with the production flags',
  Tunnel = 'a public tunnel so machines can reach the app and the relay',
  Relay = 'a relay as in production',
  Machines = 'real Agent37 machines on the template to release',
  Repo = 'a public GitHub test repo with commits to push',
  Browsers = 'WebKit 390 and Chromium 1440',
  Phone = 'the iPhone app open code driven against the server'
}

export type Journey = { id: number; name: string; needs: Need[] };

const OPEN: Need[] = [Need.Database, Need.WebApp, Need.Tunnel, Need.Relay, Need.Machines, Need.Repo, Need.Browsers];

export const JOURNEYS: Journey[] = [
  { id: 1, name: 'first open to the live page', needs: OPEN },
  { id: 2, name: 'edit a text, a colour, a board with picture and note, wait for the save', needs: OPEN },
  { id: 3, name: 'leave: machine stops by itself, session closed, right cost', needs: OPEN },
  { id: 4, name: 'reopen: the work is there', needs: OPEN },
  { id: 5, name: 'new commits on GitHub, reopen', needs: OPEN },
  { id: 6, name: 'template changed (old machine), reopen', needs: OPEN },
  { id: 7, name: 'same project from two devices, then one closes', needs: OPEN },
  { id: 8, name: 'used 12 minutes with small touches: never stopped, no false banner', needs: OPEN },
  { id: 9, name: 'left idle: banner, then sleep, then reopen', needs: OPEN },
  { id: 10, name: 'failed boot: words and try again within 3 minutes, then works', needs: OPEN },
  { id: 11, name: 'server redeployed in the middle of an open', needs: OPEN },
  { id: 12, name: 'cap really reached: warned before, told why', needs: OPEN },
  { id: 13, name: 'site missing its keys', needs: OPEN },
  { id: 14, name: 'private and public repo, name with uppercase', needs: OPEN },
  { id: 15, name: 'a free team is refused', needs: [Need.Database, Need.WebApp, Need.Browsers] },
  { id: 17, name: 'every edit kind, desktop and phone: in the source, and after a stop and reopen', needs: OPEN },
  { id: 18, name: 'open again when the stop warning is at 0 s', needs: OPEN },
  { id: 19, name: 'come back to a stopped project: fresh context and same tab, desktop and 390', needs: OPEN },
  { id: 20, name: 'come back while the machine is stopping: saving words, then the editor by itself, web and phone code', needs: OPEN },
  { id: 21, name: 'the machine is gone: text, colour and board come back on a new one from the private copy', needs: OPEN },
  { id: 22, name: 'the project is already hosted live elsewhere: the page goes in, no second machine', needs: OPEN },
  { id: 23, name: 'try again after the machine stopped: the old link and the phone code reach a machine, never an empty share', needs: OPEN },
  { id: 24, name: 'stop while fetching: the saved copy before and after is the same, text, colour and board come back', needs: OPEN },
  { id: 25, name: 'normal stop of a public repo: no Feega refs on GitHub, the private copy holds the last edit', needs: OPEN },
  { id: 26, name: 'first edit at once: never Saved before a private copy exists, and it survives a deleted machine', needs: OPEN },
  { id: 27, name: 'stopped while fetching with nothing saved: the site shows, never an empty project', needs: OPEN },
  { id: 28, name: 'a disk made before the fix (template g): second and third edit kept, copy changes at the stop, also after a stop while starting', needs: OPEN },
  { id: 29, name: 'a person removes most files on purpose: files-missing shown, meant save accepted, the next edit saves', needs: OPEN },
  { id: 30, name: 'rebuild on a new template keeps private files: chats, attachments and .env.local, same bytes, old machine gone after', needs: OPEN },
  { id: 31, name: 'locked past the stop, back in the same tab: a new session address, same page, no hash, on the second page, phone and desktop', needs: OPEN },
  { id: 32, name: 'phone edits with the sheet on every frame: colour, size, spacing', needs: OPEN },
  { id: 33, name: 'Save and Pull in Cloud: a feega/ branch on GitHub, a link, no buttons for a viewer, desktop and phone', needs: OPEN },
  { id: 34, name: 'seconds from an edit on the machine to a new private copy, three times', needs: OPEN },
  { id: 35, name: 'cut off while editing: the cut-off card, the line back, one edit once, the lost edit named', needs: OPEN },
  { id: 36, name: 'an untouched tab after the idle stop: went to sleep, no machine for 3 minutes', needs: OPEN },
  { id: 16, name: 'iPhone app: its open code against the same server', needs: [Need.Database, Need.WebApp, Need.Tunnel, Need.Relay, Need.Machines, Need.Repo, Need.Phone] }
];
