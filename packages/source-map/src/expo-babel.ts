import type { NodePath, PluginObj } from '@babel/core';
import type * as BabelTypes from '@babel/types';
import { sourceId } from './source-id.ts';

type Caller = { platform?: string; isDev?: boolean } | undefined;

type Api = { types: typeof BabelTypes; caller: <T>(read: (caller: Caller) => T) => T };

const PRIMITIVE_MODULES = new Set(['react-native', 'react-native-web']);
const REANIMATED = 'react-native-reanimated';
const ANIMATED_MODULES = new Set([...PRIMITIVE_MODULES, REANIMATED]);
const ANIMATED = 'Animated';
const DEPENDENCY = /[\\/]node_modules[\\/]/;
const COMPONENT_NAME = /^[A-Z]/;
const STAMP_PROP = 'dataSet';
const STAMP_KEY = 'feegaSrc';

type Names = { primitives: Set<string>; animated: Set<string>; namespaces: Set<string> };

function namesOf(program: NodePath<BabelTypes.Program>): Names {
  const names: Names = { primitives: new Set(), animated: new Set(), namespaces: new Set() };

  for (const statement of program.node.body) {
    if (statement.type !== 'ImportDeclaration') {
      continue;
    }
    const module = statement.source.value;
    for (const specifier of statement.specifiers) {
      const imported = specifier.type === 'ImportSpecifier' ? (specifier.imported.type === 'Identifier' ? specifier.imported.name : specifier.imported.value) : null;
      const defaultAnimated = specifier.type === 'ImportDefaultSpecifier' && module === REANIMATED;
      if (ANIMATED_MODULES.has(module) && (imported === ANIMATED || defaultAnimated)) {
        names.animated.add(specifier.local.name);
      }
      if (PRIMITIVE_MODULES.has(module) && specifier.type === 'ImportNamespaceSpecifier') {
        names.namespaces.add(specifier.local.name);
      }
      if (PRIMITIVE_MODULES.has(module) && imported !== null && COMPONENT_NAME.test(imported) && imported !== ANIMATED) {
        names.primitives.add(specifier.local.name);
      }
    }
  }

  return names;
}

function isPrimitive(name: BabelTypes.JSXOpeningElement['name'], names: Names): boolean {
  if (name.type === 'JSXIdentifier') {
    return names.primitives.has(name.name);
  }
  if (name.type !== 'JSXMemberExpression' || name.object.type !== 'JSXIdentifier') {
    return false;
  }

  return (names.animated.has(name.object.name) || names.namespaces.has(name.object.name)) && COMPONENT_NAME.test(name.property.name);
}

const hasDataSet = (element: BabelTypes.JSXOpeningElement) => element.attributes.some((attribute) => attribute.type === 'JSXAttribute' && attribute.name.name === STAMP_PROP);

export default function feegaSource(api: Api, options: { root: string }): PluginObj {
  const t = api.types;
  const web = api.caller((caller) => caller?.platform === 'web' && caller?.isDev === true);

  return {
    name: 'feega-source-expo',
    pre(file) {
      const filename = file.opts.filename;
      if (!web || !filename || DEPENDENCY.test(filename)) {
        return;
      }

      const id = sourceId(options.root, filename);
      const names = namesOf(file.path);

      file.path.traverse({
        JSXOpeningElement(path) {
          const { node } = path;
          if (!node.loc || hasDataSet(node) || !isPrimitive(node.name, names)) {
            return;
          }

          const value = t.stringLiteral(`${id}:${node.loc.start.line}:${node.loc.start.column + 1}`);
          const stamp = t.jsxAttribute(t.jsxIdentifier(STAMP_PROP), t.jsxExpressionContainer(t.objectExpression([t.objectProperty(t.identifier(STAMP_KEY), value)])));
          node.attributes.unshift(stamp);
        }
      });
    },
    visitor: {}
  };
}
