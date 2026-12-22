const PROJECT_PLUGIN = 'feega-source-map';

export function dropProjectPlugin(editorPlugin) {
  return {
    name: 'feega-drop-project-bridge',
    configResolved(config) {
      const duplicates = config.plugins.filter((plugin) => plugin.name === PROJECT_PLUGIN && plugin !== editorPlugin);

      duplicates.forEach((plugin) => config.plugins.splice(config.plugins.indexOf(plugin), 1));
    }
  };
}
