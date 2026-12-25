export type AskAction = { label: string; run: () => void };

export type Ask = { id: string; text: string; actions: AskAction[]; dismiss: AskAction; onhold?: (held: boolean) => void };

export const asks: { list: Ask[] } = $state({ list: [] });

export const FEEGO_CAN_ASK_MAX_ACTIONS = 2;

export function askFromApp(ask: Ask) {
  const known = asks.list.find((one) => one.id === ask.id);
  if (known?.text === ask.text) {
    return;
  }
  known && withdrawAsk(ask.id);
  asks.list.push({ ...ask, actions: ask.actions.slice(0, FEEGO_CAN_ASK_MAX_ACTIONS) });
}

export function withdrawAsk(id: string) {
  if (!asks.list.some((one) => one.id === id)) {
    return;
  }
  asks.list = asks.list.filter((one) => one.id !== id);
}

export function answerAsk(id: string, action: AskAction) {
  withdrawAsk(id);
  action.run();
}
