import type { Answers } from '../../../src/lib/onboarding/profile';

const PLUS = /\+/g;

const safe = (value: string) => value.replace(PLUS, '_plus');

export function profileChoices(answers: Answers): string[] {
  const choices = [`role:${answers.role}`, `setting:${answers.setting}`];

  if (answers.teamSize) {
    choices.push(`team_size:${safe(answers.teamSize)}`);
  }

  if (answers.foundVia) {
    choices.push(`found_via:${answers.foundVia}`);
  }

  return choices;
}
