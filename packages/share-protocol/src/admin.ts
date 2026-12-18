export const ADMIN_PATH = '/admin';

export enum AdminOp {
  Kick = 'kick',
  Restore = 'restore',
  Role = 'role',
  Revoke = 'revoke'
}

export type AdminRole = 'viewer' | 'editor';

export type AdminCommand = { op: AdminOp.Kick | AdminOp.Restore; userId: string } | { op: AdminOp.Role; userId: string; role: AdminRole } | { op: AdminOp.Revoke };

const ROLES: readonly string[] = ['viewer', 'editor'] satisfies AdminRole[];

const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value !== '';

export function commandOf(value: unknown): AdminCommand | null {
  const body = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  if (body.op === AdminOp.Revoke) {
    return { op: AdminOp.Revoke };
  }
  if ((body.op === AdminOp.Kick || body.op === AdminOp.Restore) && nonEmpty(body.userId)) {
    return { op: body.op, userId: body.userId };
  }
  if (body.op === AdminOp.Role && nonEmpty(body.userId) && ROLES.includes(body.role as string)) {
    return { op: AdminOp.Role, userId: body.userId, role: body.role as AdminRole };
  }

  return null;
}
