export enum ChatState {
  Idle = 'idle',
  Running = 'running'
}

export type MockChat = { title: string; age: string; state: ChatState };
export type MockBranch = { name: string; chats: MockChat[]; pr?: boolean };

export const MAIN_BRANCH = 'main';
export const CLOSED_COUNT = 9;

export const MOCK_BRANCHES: MockBranch[] = [
  {
    name: MAIN_BRANCH,
    chats: [
      { title: 'Page elements hierarchy', age: '', state: ChatState.Running },
      { title: 'Release process', age: '1h', state: ChatState.Idle },
      { title: 'Fix the pricing grid', age: '3h', state: ChatState.Idle }
    ]
  },
  { name: 'feat/benchmarks', chats: [{ title: 'Benchmark the canvas', age: '2d', state: ChatState.Idle }] },
  { name: 'feat/devhub', pr: true, chats: [{ title: 'Devhub onboarding', age: '1d', state: ChatState.Idle }] },
  { name: 'feat/worktree-visuals', chats: [{ title: 'Branch panel layout', age: '4m', state: ChatState.Idle }] }
];

export const EXPANDED_AT_START = [MAIN_BRANCH, 'feat/worktree-visuals'];
