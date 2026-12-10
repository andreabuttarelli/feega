const LAST_LINE_CHARS = 120;

const problemOf = (result) => {
  if (!result.editor) {
    return 'editor blank';
  }
  if (!result.app) {
    return 'app blank';
  }
  if (!result.styled) {
    return 'unstyled';
  }
  if (result.home === false) {
    return 'home missing';
  }

  return null;
};

export function cellOf(result) {
  if (!result) {
    return 'not run';
  }
  if (result.state !== 'ready') {
    return `fail ${result.state}`;
  }

  const seconds = `${Math.round(result.readyAt)}s`;
  const problem = problemOf(result);

  return problem ? `ready, ${problem} ${seconds}` : `pass ${seconds}`;
}

const lastLineOf = (log) => (log ?? '').trim().split('\n').at(-1)?.slice(0, LAST_LINE_CHARS).replaceAll('|', '/') ?? '';

const failureLogOf = ({ cold, warm }) => {
  const failed = [cold, warm].find((result) => result && (result.state !== 'ready' || problemOf(result)));

  return failed ? lastLineOf(failed.log) : '';
};

export const summaryOf = (rows) =>
  [
    '| repo | classes | cold | warm | last log line |',
    '|---|---|---|---|---|',
    ...rows.map(({ repo, classes, results }) => `| ${repo} | ${classes.join(', ')} | ${cellOf(results.cold)} | ${cellOf(results.warm)} | ${failureLogOf(results)} |`)
  ].join('\n');
