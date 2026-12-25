const ONE_BY_ONE = `  style.forEach(([value, priority], name) => {
    clonedStyle.setProperty(name, value, priority);
  });`;

const AT_ONCE = `  clonedStyle.cssText += [...style].map(([name, [value, priority]]) => \`;\${name}:\${value}\${priority ? " !" + priority : ""}\`).join("");`;

export function batchStyles(source) {
  if (!source.includes(ONE_BY_ONE)) {
    throw new Error('modern-screenshot no longer copies styles one by one: check batch-styles.mjs');
  }

  return source.replace(ONE_BY_ONE, AT_ONCE);
}
