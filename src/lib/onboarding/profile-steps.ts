export enum ProfileStep {
  Role = 'role',
  Setting = 'setting',
  Team = 'team',
  Found = 'found'
}

export const stepsFor = (sized: boolean): readonly ProfileStep[] =>
  sized ? [ProfileStep.Role, ProfileStep.Setting, ProfileStep.Team, ProfileStep.Found] : [ProfileStep.Role, ProfileStep.Setting, ProfileStep.Found];
