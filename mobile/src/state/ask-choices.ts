import type { PermissionOption } from '../transport/types';

export type AskChoices = { quick: PermissionOption[]; hidden: boolean };

export const askChoices = (options: PermissionOption[]): AskChoices => {
  const yes = options.find((option) => option.allows);
  const no = [...options].reverse().find((option) => !option.allows);
  const quick = [yes, no].filter((option): option is PermissionOption => option !== undefined);

  return { quick, hidden: options.length > quick.length };
};
