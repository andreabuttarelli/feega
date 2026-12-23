const pad = (value) => String(value).padStart(2, '0');

export const buildNumber = (date) => `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}`;

if (process.argv[1] === new URL(import.meta.url).pathname) {
  console.log(buildNumber(new Date()));
}
