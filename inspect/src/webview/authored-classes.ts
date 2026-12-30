const GENERATED_CLASS = /^(s-[\w-]{6,}|svelte-[\w]+|[\w-]+_[\w-]+__[\w-]{5})$/;

export const authoredClasses = (classes: string): string[] => classes.split(/\s+/).filter((name) => name && !GENERATED_CLASS.test(name));
