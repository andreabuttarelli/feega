const MISSING_TABLE_CODES = ['42P01', 'PGRST205', 'PGRST202'];

export const isMissingTable = (error: unknown) => MISSING_TABLE_CODES.includes((error as { code?: string } | null)?.code ?? '');
