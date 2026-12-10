type Fn = (...args: never[]) => Promise<unknown>;

const MISSING_FUNCTION_CODES = ['PGRST202', '42883'];

export const noFunction = (name: string) => Object.assign(new Error(`${name} is not available`), { code: MISSING_FUNCTION_CODES[0] });

export const isMissingFunction = (error: unknown) => MISSING_FUNCTION_CODES.includes((error as { code?: string } | null)?.code ?? '');

export function withFallback<S extends Record<string, Fn>>(primary: S, fallback: S, isMissing: (error: unknown) => boolean): S {
  const gone = new Set<string>();
  const wrapped: Record<string, Fn> = {};

  for (const name of Object.keys(primary)) {
    wrapped[name] = async (...args) => {
      if (gone.has(name)) {
        return fallback[name](...args);
      }

      try {
        return await primary[name](...args);
      } catch (error) {
        if (!isMissing(error)) {
          throw error;
        }

        gone.add(name);
        return fallback[name](...args);
      }
    };
  }

  return wrapped as S;
}
