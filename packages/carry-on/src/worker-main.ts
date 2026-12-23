import { work, type WorkerAsk } from './worker';

const ASK_ARGUMENT = 2;

process.env.GIT_OPTIONAL_LOCKS = '0';

const ask = JSON.parse(process.argv[ASK_ARGUMENT]) as WorkerAsk;

work(ask)
  .then((answer) => process.stdout.write(JSON.stringify(answer)))
  .catch((error) => {
    process.stderr.write(String(error?.message ?? error));
    process.exitCode = 1;
  });
