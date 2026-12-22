import { AttachClient, AttachKind, Outcome, type Ready, type Refused } from '../../share-protocol/src/attach';
import type { HostLink, Wire } from './client';

export const ATTACH_ANSWER_MS = 4000;

const STOPS: Outcome[] = [Outcome.UpdateHost, Outcome.UpdateClient];

export type Attached = { outcome: Outcome; link: HostLink };

export class Attacher {
  private app = new AttachClient();

  attach(link: HostLink, answerMs: number = ATTACH_ANSWER_MS): Promise<Attached> {
    return new Promise((resolve) => {
      const listeners = new Set<(message: Wire) => void>();
      const held: Wire[] = [];
      let decided = false;

      const decide = (outcome: Outcome) => {
        if (decided) {
          return;
        }

        decided = true;
        clearTimeout(timer);
        STOPS.includes(outcome) && link.close();
        resolve({ outcome, link: handed });
      };

      const deliver = (message: Wire) => (listeners.size === 0 ? held.push(message) : listeners.forEach((handle) => handle(message)));

      const handed: HostLink = {
        send: (message) => link.send(message),
        close: () => link.close(),
        closed: (handle) => link.closed(handle),
        listen: (handle) => {
          listeners.add(handle);
          held.splice(0).forEach(handle);

          return () => void listeners.delete(handle);
        }
      };

      const timer = setTimeout(() => decide(this.app.silent().outcome), answerMs);

      link.listen((message) => {
        if (message.kind === AttachKind.Ready) {
          decide(this.app.ready(message as unknown as Ready).outcome);

          return;
        }

        if (message.kind === AttachKind.Refused) {
          decide(this.app.refused(message as unknown as Refused).outcome);

          return;
        }

        const { deliver: plain } = this.app.heard(JSON.stringify(message));
        plain !== null && deliver(JSON.parse(plain) as Wire);
      });

      link.send(this.app.hello());
    });
  }
}
