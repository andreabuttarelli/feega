import { builtinResolvers, makeFsImporter, parse, type Documentation } from 'react-docgen';
import { parse as parseTs, parseExpression } from '@babel/parser';
import { withHints } from './jsdoc-hints.ts';
import { declarationsOf, literalOf as nodeLiteralOf, typeOf as declaredTypeOf, type TsNode } from './ts-controls.ts';
import { TypeTag, controlOf, tagOfFallback, type PropControl, type PropMember, type PropType, type PropValue, type Scalar } from './prop-model.ts';

export { PropKind, type PropControl, type PropValue } from './prop-model.ts';

type PropDoc = NonNullable<Documentation['props']>[string];
type Shape = { name: string; raw?: string; value?: unknown; elements?: Shape[]; type?: string; required?: boolean; signature?: { properties?: { key: string; value: Shape }[] } };
type Declared = Map<string, TsNode>;

const NO_DECLARATIONS: Declared = new Map();
const DECLARED_DEPTH = 0;

const NODE_TYPE = /ReactNode|ReactElement|JSX/;
const ARRAY_NAMES = new Set(['Array', 'ReadonlyArray', 'tuple']);
const OBJECT_NAMES = new Set(['object', 'Record', 'Partial', 'Required', 'Readonly', 'Pick', 'Omit', 'Map', 'Set']);
const NAMED_TYPE = /^[A-Z]/;
const FUNCTION_SIGNATURE = 'function';

const resolver = new builtinResolvers.FindExportedDefinitionsResolver({ limit: 0 });
const importer = makeFsImporter();

function literalOf(raw: string): PropValue | undefined {
  try {
    return nodeLiteralOf(parseExpression(raw));
  } catch {
    return undefined;
  }
}

const tagged = (tag: TypeTag): (() => PropType) => () => ({ tag });

function literalType(shape: Shape): PropType {
  const literal = literalOf(String(shape.value));
  return typeof literal === 'object' || literal === undefined ? { tag: TypeTag.Unknown } : { tag: TypeTag.Literal, literal };
}

const TS_TYPES: Record<string, (shape: Shape, declared: Declared) => PropType> = {
  string: tagged(TypeTag.String),
  number: tagged(TypeTag.Number),
  boolean: tagged(TypeTag.Boolean),
  null: tagged(TypeTag.Nullish),
  undefined: tagged(TypeTag.Nullish),
  literal: literalType,
  Date: tagged(TypeTag.Date),
  Function: tagged(TypeTag.Function),
  signature: signatureType,
  union: (shape, declared) => ({ tag: TypeTag.Union, members: (shape.elements ?? []).map((member) => typeOfTs(member, declared)) })
};

function signatureType(shape: Shape, declared: Declared): PropType {
  if (shape.type === FUNCTION_SIGNATURE) {
    return { tag: TypeTag.Function };
  }
  const fields: PropMember[] = (shape.signature?.properties ?? []).map(({ key, value }) => ({ name: key, optional: value.required === false, type: typeOfTs(value, declared) }));

  return { tag: TypeTag.Object, fields };
}

function arrayType(shape: Shape, declared: Declared): PropType {
  const element = shape.elements?.[0];

  return { tag: TypeTag.Array, ...(element && { element: typeOfTs(element, declared) }) };
}

function typeOfTs(shape: Shape, declared: Declared): PropType {
  if (NODE_TYPE.test(shape.raw ?? shape.name)) {
    return { tag: TypeTag.Node };
  }
  if (ARRAY_NAMES.has(shape.name)) {
    return arrayType(shape, declared);
  }
  const declaration = declared.get(shape.name);
  if (declaration) {
    return declaredTypeOf(declaration, { declared, depth: DECLARED_DEPTH });
  }
  const named = OBJECT_NAMES.has(shape.name) || (!(shape.name in TS_TYPES) && NAMED_TYPE.test(shape.name));
  return (named ? tagged(TypeTag.Object) : (TS_TYPES[shape.name] ?? tagged(TypeTag.Unknown)))(shape, declared);
}

function enumType(shape: Shape): PropType {
  const options = (shape.value as { value: string }[]).map((entry) => literalOf(entry.value));
  return options.every((option) => typeof option !== 'object' && option !== undefined) ? { tag: TypeTag.Union, members: options.map((literal) => ({ tag: TypeTag.Literal, literal: literal as Scalar })) } : { tag: TypeTag.Unknown };
}

const PROP_TYPES: Record<string, (shape: Shape) => PropType> = {
  bool: tagged(TypeTag.Boolean),
  string: tagged(TypeTag.String),
  number: tagged(TypeTag.Number),
  node: tagged(TypeTag.Node),
  element: tagged(TypeTag.Node),
  func: tagged(TypeTag.Function),
  array: tagged(TypeTag.Array),
  arrayOf: tagged(TypeTag.Array),
  object: tagged(TypeTag.Object),
  objectOf: tagged(TypeTag.Object),
  shape: tagged(TypeTag.Object),
  exact: tagged(TypeTag.Object),
  instanceOf: (shape) => ({ tag: shape.value === 'Date' ? TypeTag.Date : TypeTag.Object }),
  enum: (shape) => (Array.isArray(shape.value) ? enumType(shape) : { tag: TypeTag.Unknown })
};

const typeOfPropType = (shape: Shape): PropType => (PROP_TYPES[shape.name] ?? tagged(TypeTag.Unknown))(shape);

function typeOfDoc(doc: PropDoc, fallback: PropValue | undefined, declared: Declared): PropType | null {
  if (doc.tsType) {
    return typeOfTs(doc.tsType as Shape, declared);
  }
  return doc.type ? typeOfPropType(doc.type as Shape) : fallback === undefined ? null : { tag: tagOfFallback(fallback) };
}

function controlOfDoc(name: string, doc: PropDoc, declared: Declared): PropControl | null {
  const fallback = doc.defaultValue ? literalOf(String(doc.defaultValue.value)) : undefined;
  return controlOf({ name, optional: !doc.required, type: typeOfDoc(doc, fallback, declared), fallback });
}

function documentsOf(code: string, filename: string): Documentation[] | null {
  try {
    return parse(code, { filename, resolver, importer, babelOptions: { babelrc: false, configFile: false } }) as Documentation[];
  } catch {
    return null;
  }
}

const controlsOfDoc = (doc: Documentation, declared: Declared): PropControl[] => Object.entries(doc.props ?? {}).flatMap(([prop, propDoc]) => controlOfDoc(prop, propDoc, declared) ?? []);

function declaredIn(code: string): Declared {
  try {
    return declarationsOf(parseTs(code, { sourceType: 'module', plugins: ['typescript', 'jsx'] }).program.body as TsNode[]);
  } catch {
    return NO_DECLARATIONS;
  }
}

const isDefaultExport = (doc: Documentation) => (doc as { exportName?: string }).exportName === 'default';

export function controlsOf(code: string, filename: string, name: string): PropControl[] | null {
  const docs = documentsOf(code, filename);
  const doc = docs?.find((d) => d.displayName === name) ?? docs?.find(isDefaultExport) ?? (docs?.length === 1 ? docs[0] : undefined);
  return doc ? controlsOfDoc(doc, declaredIn(code)) : null;
}

export const DEFAULT_ENTRY = 'default';

const hintedControls = (doc: Documentation, declared: Declared, code: string): PropControl[] => withHints(controlsOfDoc(doc, declared), code) ?? [];

export function controlsByName(code: string, filename: string): Record<string, PropControl[]> | null {
  const docs = documentsOf(code, filename);
  if (!docs?.length) {
    return null;
  }
  const declared = declaredIn(code);
  const named = docs.flatMap((doc) => (doc.displayName ? [[doc.displayName, hintedControls(doc, declared, code)] as const] : []));
  const fallback = docs.find(isDefaultExport) ?? (docs.length === 1 ? docs[0] : undefined);
  return Object.fromEntries([...named, ...(fallback ? [[DEFAULT_ENTRY, hintedControls(fallback, declared, code)] as const] : [])]);
}
