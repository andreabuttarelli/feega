import type { RoleLook } from './design-issues';
import type { Heard } from './page-titles';

export enum Role {
  PageTitle = 'pageTitle',
  SectionTitle = 'sectionTitle',
  MainButton = 'mainButton',
  SecondButton = 'secondButton',
  Field = 'field'
}

type RoleRow = { label: string; value: (look: RoleLook) => string };

const text = (look: RoleLook) => `${look.size}px, weight ${look.weight}, ${look.color}`;
const button = (look: RoleLook) => `${text(look)}, radius ${look.radius}px, fill ${look.fill}, border ${look.border}`;

export const ROLES: Record<Role, RoleRow> = {
  [Role.PageTitle]: { label: 'page title', value: text },
  [Role.SectionTitle]: { label: 'section title', value: text },
  [Role.MainButton]: { label: 'main button', value: button },
  [Role.SecondButton]: { label: 'second button', value: button },
  [Role.Field]: { label: 'field', value: (look) => `${look.size}px, radius ${look.radius}px, border ${look.border}` }
};

const ALL_ROLES = Object.values(Role);

export const MIN_PAGES = 2;

export type Looks = Partial<Record<Role, RoleLook>>;

export type Rule = { role: Role; value: string; pages: number; sample: RoleLook };

export type Difference = { role: Role; route: string; value: string; rule: string };

export const looksByRoute = (heard: Record<string, Heard>): Record<string, Looks> => {
  const widest = new Map<string, Heard>();
  for (const one of Object.values(heard)) {
    const kept = widest.get(one.route);
    if (!kept || one.report.viewport.w > kept.report.viewport.w) {
      widest.set(one.route, one);
    }
  }

  return Object.fromEntries([...widest.entries()].map(([route, one]) => [route, (one.report.design?.roles ?? {}) as Looks]));
};

export function rulesOf(looks: Record<string, Looks>): Rule[] {
  return ALL_ROLES.flatMap((role) => {
    const counts = new Map<string, Rule>();
    for (const found of Object.values(looks)) {
      const look = found[role];
      if (!look) {
        continue;
      }
      const value = ROLES[role].value(look);
      const rule = counts.get(value) ?? { role, value, pages: 0, sample: look };
      rule.pages += 1;
      counts.set(value, rule);
    }
    const usual = [...counts.values()].sort((a, b) => b.pages - a.pages)[0];

    return usual && usual.pages >= MIN_PAGES ? [usual] : [];
  });
}

export const exceptionKey = (role: Role, route: string) => `${role}|${route}`;

export function differences(before: Record<string, Looks>, after: Record<string, Looks>, changed: string[], rules: Rule[], exceptions: Set<string>): Difference[] {
  return changed.flatMap((route) =>
    rules.flatMap((rule) => {
      const now = after[route]?.[rule.role];
      const was = before[route]?.[rule.role];
      if (!now || exceptions.has(exceptionKey(rule.role, route))) {
        return [];
      }
      const value = ROLES[rule.role].value(now);
      const moved = !was || ROLES[rule.role].value(was) !== value;

      return moved && value !== rule.value ? [{ role: rule.role, route, value, rule: rule.value }] : [];
    })
  );
}

export const rulesBlock = (rules: Rule[]): string => {
  if (rules.length === 0) {
    return '';
  }
  const lines = rules.map((rule) => `- ${ROLES[rule.role].label}: ${rule.value}`);

  return ['Feega project roles, measured on the live pages. Reuse them. Never make another style for the same role.', ...lines].join('\n');
};

export const sizeOf = (value: string): string => value.split(',')[0];

export const differenceLine = (one: Difference): string => `this ${ROLES[one.role].label} is ${sizeOf(one.value)}, your others are ${sizeOf(one.rule)}`;

export const fixRequest = (one: Difference): string => `On ${one.route} the ${ROLES[one.role].label} is ${one.value}. Make it ${one.rule}, the same as the other pages. Reuse the component or class that already makes it.`;

const KEY = (project: string) => `feega.roles.exceptions.${project}`;

export function loadExceptions(project: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY(project)) ?? '[]'));
  } catch {
    return new Set();
  }
}

export function saveExceptions(project: string, exceptions: Set<string>) {
  try {
    localStorage.setItem(KEY(project), JSON.stringify([...exceptions]));
  } catch {
    return;
  }
}
