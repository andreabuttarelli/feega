import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pad = (value) => String(value).padStart(2, '0');

export const buildNumber = (date) => `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}`;

if (realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  console.log(buildNumber(new Date()));
}
