const RUNTIME = /svelte\/src\/internal\/client\/runtime\.js$/;
const BATCH = /svelte\/src\/internal\/client\/reactivity\/batch\.js$/;

const ASK_SAFELY = `export function is_dirty(reaction) {
	try {
		return is_dirty_or_fails(reaction);
	} catch (error) {
		if ((reaction.f & DERIVED) !== 0) throw error;
		return true;
	}
}

function is_dirty_or_fails(reaction) {`;

const UPDATE_ALONE = `function update_effect_alone(effect) {
	try {
		update_effect(effect);
	} catch (error) {
		setTimeout(() => {
			throw error;
		});
	}
}
`;

const REPLACED = [
  { file: RUNTIME, from: 'export function is_dirty(reaction) {', to: ASK_SAFELY },
  { file: BATCH, from: '} else if (is_dirty(effect)) {\n\t\t\t\t\tupdate_effect(effect);', to: '} else if (is_dirty(effect)) {\n\t\t\t\t\tupdate_effect_alone(effect);' },
  { file: BATCH, from: 'var version = write_version;\n\t\t\tupdate_effect(effect);', to: 'var version = write_version;\n\t\t\tupdate_effect_alone(effect);' },
  { file: BATCH, from: 'function flush_queued_effects(', to: `${UPDATE_ALONE}\nfunction flush_queued_effects(` }
];

export function isolated(code, id) {
  return REPLACED.filter(({ file }) => file.test(id)).reduce((changed, { from, to }) => {
    if (changed.split(from).length !== 2) {
      throw new Error(`Svelte changed: "${from.split('\n')[0]}" is not once in ${id}. See inspect/effect-isolation.mjs`);
    }

    return changed.replace(from, () => to);
  }, code);
}

export const effectIsolation = () => ({
  name: 'effect-isolation',
  enforce: 'pre',
  transform: (code, id) => {
    const file = id.split('?')[0];

    return RUNTIME.test(file) || BATCH.test(file) ? { code: isolated(code, file), map: null } : null;
  }
});
