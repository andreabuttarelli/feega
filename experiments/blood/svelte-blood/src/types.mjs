// Blood types as data: {k:'f64'|'str'|'bool'|'vec'|'opt'|'struct'|'fn'|'unknown'}
export class Gap extends Error {
  constructor(kind, note, severity = 'high') { super(note); this.kind = kind; this.severity = severity; }
}
export const F64 = { k: 'f64' }, STR = { k: 'str' }, BOOL = { k: 'bool' }, UNKNOWN = { k: 'unknown' };
export const vec = (e) => ({ k: 'vec', e });
export const opt = (e) => ({ k: 'opt', e });
export const isCopy = (t) => t.k === 'f64' || t.k === 'bool';

const RESERVED = new Set(('as async await break const continue else enum false fn for if impl in is let linear loop match move mut namespace pub priv priv return self struct trait true type use view where while region recur ' +
  'service layer needs fails fail try catch defer provide requires ensures unsafe extern dyn yield box from with').split(' '));
export const ident = (n) => {
  let s = String(n).replace(/[^A-Za-z0-9_]/g, '_');
  if (/^\d/.test(s)) s = '_' + s;
  return RESERVED.has(s) ? s + '_' : s;
};
export const snake = (n) => ident(String(n).replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toLowerCase());
export const pascal = (n) => snake(n).split('_').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');

export const typeText = (t) =>
  t.k === 'vec' ? `Vec<${typeText(t.e)}>` : t.k === 'opt' ? `Option<${typeText(t.e)}>` :
  t.k === 'struct' ? `app.types.${t.n}` : t.k === 'unknown' ? 'str' : t.k;
export const defaultOf = (t) =>
  t.k === 'f64' ? '0.0' : t.k === 'bool' ? 'false' : t.k === 'vec' ? '[]' : t.k === 'opt' ? '.None' :
  t.k === 'struct' ? `app.types.${t.n} {}` : '""';

export const str = (s) => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '$$$$').replace(/\n/g, '\\n').replace(/\r/g, '').replace(/\t/g, '\\t') + '"';
export const float = (n) => { const s = String(n); return /[.e]/.test(s) ? s : s + '.0'; };

/** Shared struct declarations collected from every file (namespace app.types). */
export class Types {
  constructor() { this.decls = new Map(); this.structs = new Map(); this.aliases = new Map(); this.enums = new Map(); }
  /** Registers a declaration of one file; files that reuse a name get distinct keys. */
  /** Members of an `enum` or a `const X = {..} as const` of literals, or null. */
  static enumOf(node) {
    const members = new Map();
    if (node.type === 'TSEnumDeclaration') {
      let next = 0;
      for (const m of node.members) {
        const v = m.initializer ? m.initializer.value : next;
        if (!['string', 'number'].includes(typeof v)) return null;
        members.set(m.id.name ?? m.id.value, v);
        next = typeof v === 'number' ? v + 1 : next;
      }
    } else if (node.type === 'TSAsExpression' && node.expression.type === 'ObjectExpression') {
      for (const p of node.expression.properties) {
        if (p.type !== 'Property' || !['string', 'number'].includes(typeof p.value.value)) return null;
        members.set(p.key.name ?? p.key.value, p.value.value);
      }
    } else return null;
    return members.size && new Set([...members.values()].map((v) => typeof v)).size === 1 ? members : null;
  }
  enumType(name) {
    const m = this.enums.get(this.scope?.get('#' + name));
    return m ? (typeof m.values().next().value === 'string' ? STR : F64) : null;
  }
  declareEnum(scope, name, node) {
    const members = Types.enumOf(node);
    if (!members) return false;
    let key = name;
    for (let i = 2; this.enums.has(key); i++) key = name + i;
    this.enums.set(key, members);
    scope.set('#' + name, key);
    return true;
  }
  declare(scope, name, node) {
    let key = name;
    for (let i = 2; this.decls.has(key) && this.decls.get(key) !== node; i++) key = name + i;
    this.decls.set(key, node);
    scope.set(name, key);
    node.scope = scope;
  }
  /** Members of a type written inline: a literal, a named type or an intersection of those. */
  membersOf(node, seen = new Set()) {
    if (node.type === 'TSTypeLiteral') return node.members;
    if (node.type === 'TSParenthesizedType') return this.membersOf(node.typeAnnotation, seen);
    if (node.type === 'TSTypeReference') {
      const d = this.decls.get(this.scope?.get(node.typeName.name) ?? node.typeName.name);
      return d ? this.members(d, seen) : null;
    }
    if (node.type !== 'TSIntersectionType') return null;
    const parts = node.types.map((t) => this.membersOf(t, seen));
    return parts.every(Boolean) ? parts.flat() : null;
  }
  members(d, seen = new Set()) {
    if (seen.has(d)) return null;
    seen.add(d);
    const node = d.type === 'TSInterfaceDeclaration' ? null : d.typeAnnotation;
    if (node) return this.membersOf(node, seen);
    const out = [];
    for (const x of d.extends ?? []) {
      const base = this.decls.get(d.scope?.get(x.expression.name) ?? x.expression.name);
      const m = base && this.members(base, seen);
      if (!m) return null;
      out.push(...m);
    }
    return [...out, ...d.body.body];
  }
  fromTs(node, hint = 'Anon') {
    if (!node) return UNKNOWN;
    switch (node.type) {
      case 'TSNumberKeyword': return F64;
      case 'TSStringKeyword': return STR;
      case 'TSBooleanKeyword': return BOOL;
      case 'TSTypeAnnotation': case 'TSParenthesizedType': return this.fromTs(node.typeAnnotation, hint);
      case 'TSArrayType': { const e = this.fromTs(node.elementType, hint + 'Item'); return e.k === 'unknown' ? UNKNOWN : vec(e); }
      case 'TSLiteralType': return typeof node.literal.value === 'string' ? STR : typeof node.literal.value === 'number' ? F64 : BOOL;
      case 'TSTypeOperator': return node.operator === 'readonly' ? this.fromTs(node.typeAnnotation, hint) : UNKNOWN;
      case 'TSIndexedAccessType': return (node.objectType.type === 'TSTypeQuery' || node.objectType.typeAnnotation?.type === 'TSTypeQuery') ? this.enumType((node.objectType.typeAnnotation ?? node.objectType).exprName.name) ?? UNKNOWN : UNKNOWN;
      case 'TSFunctionType': return { k: 'fn', params: (node.parameters ?? []).map((p) => this.fromTs(p.typeAnnotation)) };
      case 'TSUnionType': {
        const nul = (x) => x.type === 'TSNullKeyword' || x.type === 'TSUndefinedKeyword';
        const rest = node.types.filter((x) => !nul(x)).map((x) => this.fromTs(x, hint));
        const t = rest[0];
        if (!t || rest.some((r) => r.k !== t.k || r.n !== t.n)) return UNKNOWN;
        return rest.length < node.types.length && t.k !== 'fn' && t.k !== 'opt' ? opt(t) : t;
      }
      case 'TSTypeLiteral': return this.struct(hint, node.members);
      case 'TSTypeReference': {
        const n = node.typeName.name, args = (node.typeArguments || node.typeParameters)?.params;
        if (n === 'Array') { const e = this.fromTs(args?.[0], hint + 'Item'); return e.k === 'unknown' ? UNKNOWN : vec(e); }
        if (n === 'Snippet') return { k: 'fn', snippet: true };
        if (this.enumType(n) && !this.scope?.has(n)) return this.enumType(n);
        const key = this.scope?.get(n) ?? n;
        const d = this.decls.get(key);
        if (!d) return UNKNOWN;
        const saved = this.scope;
        this.scope = d.scope ?? saved;
        try {
          const members = this.members(d);
          if (members) return this.struct(key, members);
          if (d.type === 'TSInterfaceDeclaration') return UNKNOWN;
          if (this.aliases.has(key)) return this.aliases.get(key);
          this.aliases.set(key, UNKNOWN);
          const t = this.fromTs(d.typeAnnotation, key);
          this.aliases.set(key, t);
          return t;
        } finally { this.scope = saved; }
      }
      default: return UNKNOWN;
    }
  }
  struct(name, members) {
    const n = pascal(name) || 'Anon';
    const have = this.structs.get(n);
    if (have) return { k: 'struct', n };
    const fields = new Map();
    this.structs.set(n, fields);
    for (const m of members) {
      if (m.type !== 'TSPropertySignature') continue;
      const key = m.key.name ?? m.key.value;
      let t = this.fromTs(m.typeAnnotation, name + pascal(key));
      // A self-referencing value field has no finite default.
      // An untypable field is left out, so that reading it is reported.
      if (t.k === 'fn' || t.k === 'unknown' || (t.k === 'struct' && t.n === n)) continue;
      if (m.optional && t.k !== 'opt') t = opt(t);
      fields.set(ident(key), t);
    }
    return { k: 'struct', n };
  }
  emit() {
    let out = 'namespace app.types\n';
    for (const [n, fields] of this.structs) {
      out += `\n@derive(Eq, std.Json) pub struct ${n} {\n` + [...fields].map(([k, t]) => `    pub ${k}: ${typeText(t)} = ${defaultOf(t)}\n`).join('') + '}\n';
    }
    return out;
  }
}

// Names the generated code already binds.
const TAKEN = /^(s|p|v|th|wrap|children|m|t|b|at|i\d*|[acl]\d+|tmp\d+)$/;
export const local = (n) => (TAKEN.test(n) ? `${ident(n)}_u` : ident(n));
export const same = (a, b) => a.k === b.k && a.n === b.n && (!a.e || same(a.e, b.e));
