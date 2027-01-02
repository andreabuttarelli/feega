const { withDangerousMod } = require('@expo/config-plugins');
const { makePanel } = require('../scripts/panel.cjs');

const withPanelHtml = (config) =>
  withDangerousMod(config, [
    'ios',
    async (next) => {
      makePanel();

      return next;
    }
  ]);

module.exports = withPanelHtml;
