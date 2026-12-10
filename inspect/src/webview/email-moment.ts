export const EMAIL_AFTER_EDITS = 5;

type Moment = { asked: boolean; edits: number; busy: boolean };

export const emailMoment = ({ asked, edits, busy }: Moment): boolean => asked && edits >= EMAIL_AFTER_EDITS && !busy;
