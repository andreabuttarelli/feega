import { transformSync, type PluginObj } from '@babel/core';
import { describe, expect, it } from 'vitest';
import feegaSource from './expo-babel.ts';

const ROOT = '/work/app';
const FILE = `${ROOT}/app/index.tsx`;
const WEB = { name: 'metro', platform: 'web', isDev: true };

type Options = { filename?: string; caller?: object; plugins?: unknown[] };

const SCREEN = `import { View, Text as Label, Pressable, Image, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { Card } from '../components/card';

export default function Screen() {
  return (
    <View style={styles.box}>
      <Label>Welcome</Label>
      <Pressable onPress={() => {}}>
        <Image source={require('./a.png')} />
      </Pressable>
      <Animated.View />
      <Card />
      <div />
    </View>
  );
}
`;

const run = (code: string, { filename = FILE, caller = WEB, plugins = [] }: Options = {}) =>
  transformSync(code, {
    filename,
    configFile: false,
    babelrc: false,
    caller: caller as never,
    parserOpts: { plugins: ['jsx', 'typescript'] },
    plugins: [[feegaSource, { root: ROOT }], ...plugins] as never
  })!.code!;

const stamps = (code: string) => [...code.matchAll(/feegaSrc: "([^"]+)"/g)].map((found) => found[1]);

describe('feegaSource for Expo web', () => {
  it('stamps the React Native elements with file, line and column', () => {
    expect(stamps(run(SCREEN))).toEqual(['app/index.tsx:7:5', 'app/index.tsx:8:7', 'app/index.tsx:9:7', 'app/index.tsx:10:9', 'app/index.tsx:12:7']);
  });

  it('stamps through dataSet, the prop react-native-web turns into data attributes', () => {
    expect(run(SCREEN)).toMatch(/<Label dataSet=\{\{\s*feegaSrc: "app\/index.tsx:8:7"\s*\}\}>Welcome<\/Label>/);
  });

  it('leaves components of the project, lowercase tags and other imports alone', () => {
    const code = run(SCREEN);

    expect(code).toContain('<Card />');
    expect(code).toContain('<div />');
  });

  it.each([
    ['ios', { name: 'metro', platform: 'ios', isDev: true }],
    ['android', { name: 'metro', platform: 'android', isDev: true }],
    ['a production web bundle', { name: 'metro', platform: 'web', isDev: false }],
    ['a caller that is not Metro', { name: 'other' }]
  ])('stamps nothing for %s', (_, caller) => {
    expect(stamps(run(SCREEN, { caller }))).toEqual([]);
  });

  it('stamps nothing in a dependency', () => {
    expect(stamps(run(SCREEN, { filename: `${ROOT}/node_modules/ui/index.tsx` }))).toEqual([]);
  });

  it('keeps the dataSet an element already has', () => {
    const code = run(`import { View } from 'react-native';\nexport const A = () => <View dataSet={{ id: 'x' }} />;`);

    expect(stamps(code)).toEqual([]);
    expect(code).toContain("id: 'x'");
  });

  it('reads a namespace import of react-native', () => {
    expect(stamps(run(`import * as RN from 'react-native';\nexport const A = () => <RN.View />;`))).toEqual(['app/index.tsx:2:24']);
  });

  it('stamps files that import nothing from react-native as nothing', () => {
    expect(stamps(run(`export const A = () => <Text />;`))).toEqual([]);
  });

  it('still stamps when an earlier plugin rewrites the elements without positions', () => {
    const forgetful: PluginObj = {
      visitor: {
        Program: {
          enter(path) {
            path.traverse({
              JSXOpeningElement(element) {
                element.node.loc = null;
              }
            });
          }
        }
      }
    };

    expect(stamps(run(SCREEN, { plugins: [forgetful] })).length).toBe(5);
  });

  it('does not change where a plugin that must run last runs', () => {
    const order: string[] = [];
    const last: PluginObj = {
      visitor: {
        Program: {
          exit() {
            order.push('theirs');
          }
        }
      }
    };

    run(SCREEN, { plugins: [last] });

    expect(order).toEqual(['theirs']);
  });

  it('gives the same code whichever side of the last plugin it stands on', () => {
    const last = (): PluginObj => ({ visitor: { Program: { exit: (path) => void path.node.body.push({ type: 'EmptyStatement' } as never) } } });
    const before = run(SCREEN, { plugins: [last()] });
    const after = transformSync(SCREEN, { filename: FILE, configFile: false, babelrc: false, caller: WEB as never, parserOpts: { plugins: ['jsx', 'typescript'] }, plugins: [last(), [feegaSource, { root: ROOT }]] as never })!.code!;

    expect(after).toBe(before);
  });
});
