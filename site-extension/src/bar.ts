export enum Phase {
  Idle = 'idle',
  Sending = 'sending',
  Done = 'done'
}

export type Bar = { show: (count: number, phase: Phase, message: string) => void };

type Actions = { send: () => void; discard: () => void; close: () => void };

const STYLE = `
:host { all: initial; position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); z-index: 2147483647; font: 13px system-ui, sans-serif; }
.bar { display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 16px; border-radius: 10px; background: #161616; color: #f2f2f2; box-shadow: 0 8px 30px rgba(0,0,0,.35); }
.count { min-width: 90px; }
.note { color: #9a9a9a; max-width: 320px; }
button { border: 0; border-radius: 4px; padding: 7px 12px; font: inherit; cursor: pointer; background: #2a2a2a; color: #f2f2f2; }
button.send { background: #ff5a1f; color: #fff; font-weight: 600; }
button:disabled { opacity: .4; cursor: default; }
`;

function button(label: string, onClick: () => void, className = ''): HTMLButtonElement {
  const element = document.createElement('button');
  element.textContent = label;
  element.className = className;
  element.addEventListener('click', onClick);

  return element;
}

export function mountBar(actions: Actions): Bar {
  const host = document.createElement('feega-bar');
  const root = host.attachShadow({ mode: 'open' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLE);
  root.adoptedStyleSheets = [sheet];
  const wrap = document.createElement('div');
  wrap.className = 'bar';
  const count = document.createElement('span');
  count.className = 'count';
  const note = document.createElement('span');
  note.className = 'note';
  const send = button('Send', actions.send, 'send');
  const discard = button('Discard', actions.discard);
  const close = button('Close', actions.close);
  wrap.append(count, note, send, discard, close);
  root.append(wrap);
  document.documentElement.appendChild(host);

  return {
    show(changes, phase, message) {
      count.textContent = `${changes} ${changes === 1 ? 'change' : 'changes'}`;
      note.textContent = message;
      send.disabled = changes === 0 || phase === Phase.Sending;
      discard.disabled = changes === 0 || phase === Phase.Sending;
    }
  };
}
