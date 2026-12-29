import { ServerAction, ServerState, type ServerInfo } from '../messages';
import { RowKind, type MenuGroup, type MenuRow } from './menu-rows';
import { ACTION_LABEL, actionsOf, serverLook } from './server-look';

type ServerRows = { state: ServerState; reason: string; info: ServerInfo | null; act: (action: ServerAction) => void };

export const serverRow = ({ state, reason, info, act }: ServerRows): MenuRow => {
  const note = (id: string, label: string): MenuRow => ({ kind: RowKind.Note, id, label });
  const error = state === ServerState.Stopped ? reason || info?.lastError || '' : '';
  const facts: MenuGroup = [
    ...(info?.attached ? [note('server-attached', 'Attached to an app Feega did not start.')] : []),
    ...(error ? [note('server-error', error)] : []),
    ...(info ? [note('server-url', info.url), note('server-command', `${info.framework} · ${info.command}`), note('server-port', `port ${info.port}${info.pid ? ` · PID ${info.pid}` : ''}`)] : [])
  ];
  const actions: MenuGroup = actionsOf(state, info?.attached ?? false).map((action) => ({ kind: RowKind.Action, id: `server-${action}`, label: ACTION_LABEL[action].toLowerCase(), run: () => act(action) }));

  return { kind: RowKind.Page, id: 'server', label: 'app', value: serverLook(state).label.toLowerCase().replace('your app ', '').replace('app ', ''), groups: [facts, actions] };
};
