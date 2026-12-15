export enum AgentCheckout {
  Worktree = 'worktree',
  Main = 'main'
}

export const DEFAULT_CHECKOUT = AgentCheckout.Worktree;

export const AGENT_CHECKOUTS: Record<AgentCheckout, { label: string }> = {
  [AgentCheckout.Worktree]: { label: 'A separate worktree' },
  [AgentCheckout.Main]: { label: 'The main checkout' }
};

export const checkoutOf = (value: unknown): AgentCheckout => (Object.values(AgentCheckout).includes(value as AgentCheckout) ? (value as AgentCheckout) : DEFAULT_CHECKOUT);
