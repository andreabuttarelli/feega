export enum RowKind {
  Action = 'action',
  Toggle = 'toggle',
  Few = 'few',
  Many = 'many'
}

export type Choice = { value: string; label: string };

export type MenuRow =
  | { kind: RowKind.Action; id: string; label: string; run: () => void }
  | { kind: RowKind.Toggle; id: string; label: string; on: boolean; set: (on: boolean) => void }
  | { kind: RowKind.Few; id: string; label: string; value: string; options: Choice[]; set: (value: string) => void }
  | { kind: RowKind.Many; id: string; label: string; value: string; options: Choice[]; set: (value: string) => void };

export type MenuGroup = MenuRow[];

export const languageName = (code: string): string => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
};
