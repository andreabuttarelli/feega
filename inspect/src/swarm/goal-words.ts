const GOAL_WORDS: { goal: RegExp; words: string[] }[] = [
  { goal: /sign ?up|register|join|create (an )?account|onboard/i, words: ['sign up', 'signup', 'register', 'start free', 'create account', 'get started', 'join'] },
  { goal: /contact|reach|message|support/i, words: ['contact', 'say hello', 'message', 'support'] },
  { goal: /price|pricing|cost|plan/i, words: ['pricing', 'price', 'plans', 'plan'] }
];

export function wantedWords(goal: string): string[] {
  const row = GOAL_WORDS.find((one) => one.goal.test(goal));

  return row ? row.words : goal.toLowerCase().split(/\W+/).filter((word) => word.length > 3);
}
