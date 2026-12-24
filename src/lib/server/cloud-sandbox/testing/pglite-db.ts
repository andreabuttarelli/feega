import type { PGlite } from '@electric-sql/pglite';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { code?: string; message: string } | null };

enum Action {
  Select = 'select',
  Update = 'update',
  Insert = 'insert'
}

const jsonable = (row: Row): Row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value]));

export function pgliteDb(db: PGlite) {
  const from = (table: string) => {
    let action = Action.Select;
    let payload: Row = {};
    const conditions: { column: string; op: string; value: unknown }[] = [];

    const run = async (): Promise<Result> => {
      const args: unknown[] = [];
      const holder = (value: unknown) => (args.push(value), `$${args.length}`);
      const where = conditions.map(({ column, op, value }) => (value === null ? `${column} is null` : op === 'in' ? `${column} = any(${holder(value)})` : `${column} = ${holder(value)}`));
      const clause = where.length ? ` where ${where.join(' and ')}` : '';
      const columns = Object.keys(payload);
      const sql =
        action === Action.Insert
          ? `insert into public.${table} (${columns.join(', ')}) values (${columns.map((column) => holder(payload[column])).join(', ')}) returning *`
          : action === Action.Update
          ? `update public.${table} set ${Object.entries(payload).map(([column, value]) => `${column} = ${holder(value)}`).join(', ')}${clause} returning *`
          : `select * from public.${table}${clause}`;

      try {
        return { data: (await db.query<Row>(sql, args)).rows.map(jsonable), error: null };
      } catch (error) {
        return { data: null, error: { message: String(error), code: (error as { code?: string }).code } };
      }
    };

    const builder: Record<string, unknown> = {
      then: (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) => run().then(resolve, reject),
      select: () => builder,
      insert: (values: Row) => ((action = Action.Insert), (payload = values), builder),
      update: (values: Row) => ((action = Action.Update), (payload = values), builder),
      eq: (column: string, value: unknown) => (conditions.push({ column, op: 'eq', value }), builder),
      in: (column: string, value: unknown[]) => (conditions.push({ column, op: 'in', value }), builder),
      is: (column: string, value: null) => (conditions.push({ column, op: 'is', value }), builder),
      maybeSingle: async () => {
        const result = await run();

        return { ...result, data: (result.data as Row[] | null)?.[0] ?? null };
      }
    };

    return builder;
  };

  return { from } as never;
}
