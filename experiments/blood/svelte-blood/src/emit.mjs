// One Svelte component -> one Blood namespace.
import path from 'node:path';
import { Types, Gap, F64, STR, BOOL, UNKNOWN, vec, ident, local, snake, pascal, str, float, defaultOf, typeText, isCopy, same } from './types.mjs';
import { expr, stmt, own, truthy, asText, indent } from './expr.mjs';
import { lineOf, unwrap, walk } from './parse.mjs';
import { resolve, literal, inlineDecls, cssRules, utility, BREAKPOINTS, INHERITED } from './style.mjs';

const INLINE = new Set(['span', 'strong', 'b', 'em', 'i', 'small', 'code', 'a', 'button', 'label', 'input', 'img']);
const PLAIN_INLINE = new Set(['span', 'strong', 'b', 'em', 'i', 'small', 'code']);
const TAG_STYLE = {
  h1: { size: '32.0', weight: '.Bold' }, h2: { size: '24.0', weight: '.Bold' }, h3: { size: '19.0', weight: '.Bold' }, h4: { weight: '.Bold' }, h5: { size: '13.0', weight: '.Bold' }, h6: { size: '11.0', weight: '.Bold' },
  strong: { weight: '.Bold' }, b: { weight: '.Bold' }, code: { mono: 'true' }, small: { size: '13.0' },
};
const PRIMS = (t) => t.k === 'f64' || t.k === 'bool';
const blank = (n) => n.type === 'Comment' || (n.type === 'Text' && !n.data.trim());
const attr = (el, name) => el.attributes.find((a) => a.type === 'Attribute' && a.name === name);
/** Attribute value: a plain string, or an ESTree expression, or a list of parts. */
function value(a) {
  if (!a) return undefined;
  if (a.value === true) return true;
  const v = Array.isArray(a.value) ? a.value : [a.value];
  if (v.length === 1) return v[0].type === 'Text' ? v[0].data : v[0].expression;
  return { type: 'TemplateLiteral', quasis: quasis(v), expressions: v.filter((p) => p.type !== 'Text').map((p) => p.expression), start: a.start, end: a.end };
}
function quasis(parts) {
  const q = [''];
  for (const p of parts) p.type === 'Text' ? (q[q.length - 1] += p.data) : q.push('');
  return q.map((x) => ({ value: { cooked: x } }));
}
const asNode = (v) => (typeof v === 'string' || v === true ? { type: 'Literal', value: v } : v);
const isDarkToggle = (c) => (c.type === 'CallExpression' && c.callee.name === 'toggleMode') ||
  (c.type === 'CallExpression' && c.callee.property?.name === 'toggle' && c.callee.object?.property?.name === 'classList' && c.arguments[0]?.value === 'dark');

/** `a.b.c` for a chain of plain property reads, else null. */
const pathOf = (n) => (n.type === 'Identifier' ? n.name : n.type === 'MemberExpression' && !n.computed && pathOf(n.object) ? `${pathOf(n.object)}.${n.property.name}` : null);
const DEFAULTS = { fg: 'th.fg', size: '16.0', weight: '.Regular', line: '0.0', text: '.Start', mono: 'false' };
const KNOWN_TAGS = new Set('div span p h1 h2 h3 h4 h5 h6 ul ol li nav main header footer section article aside form label input textarea select option button a img br hr strong b em i small code pre table thead tbody tfoot tr td th fieldset legend figure figcaption blockquote address dl dt dd time mark abbr kbd sup sub u s svg canvas video audio iframe style script'.split(' '));
const HANDLED_ATTR = /^(class|style|id|type|role|name|for|rel|autocomplete|spellcheck|lang|alt|src|href|placeholder|value|checked|disabled|hidden|loading|decoding|width|height|xmlns|viewBox|(aria|data)-.*|on[a-z]+)$/;
const BEHAVIOUR_ATTR = new Set('contenteditable draggable open multiple action method formaction formmethod required pattern min max step minlength accept download target selected inert'.split(' '));
const DECORATION = { em: 'italic text', i: 'italic text', u: 'underline', s: 'strikethrough', sup: 'superscript', sub: 'subscript', pre: 'preserved whitespace', fieldset: 'the fieldset frame' };
const inOnScope = (env) => [...env].filter(([, e]) => !e.view);

export class Component {
  constructor(project, info) {
    Object.assign(this, { project, info, types: project.types, ns: info.ns, file: info.rel, code: info.parsed.code });
    this.state = new Map(); this.props = new Map(); this.derived = new Map(); this.consts = new Map(); this.fns = new Map(); this.snippets = new Map(); this.imports = info.imports;
    this.msgs = []; this.outs = new Map(); this.bubbles = new Set(); this.helpers = []; this.children = []; this.hasChildren = false; this.usesPath = false; this.n = 0; this.childN = 0; this.loopN = 0;
    this.top = [];
  }

  // ---------- gaps ----------
  gap(node, kind, note, severity = 'high', fn = 'draw') {
    const line = node?.start === undefined ? 1 : lineOf(this.code, node.start);
    const source = node?.start === undefined ? '' : this.code.slice(node.start, node.end).slice(0, 600);
    const id = this.project.gap({ kind, severity, file: this.file, line, source, note, blood: `src/${this.ns}.blood:${fn}` });
    return `// ${id}: ${note.replace(/\s+/g, ' ')}`;
  }
  /** Runs a translation; a Gap becomes a comment in `out` and `fallback` is returned. */
  attempt(out, node, fallback, f, fn) {
    try { return f(); } catch (e) {
      if (!(e instanceof Gap)) throw e;
      out.push(this.gap(node, e.kind, e.message, e.severity, fn));
      return fallback;
    }
  }

  // ---------- script ----------
  /** Functions and constants imported from plain TS modules, with what they use. */
  importCode() {
    const own = new Set();
    for (const n of this.info.parsed.script) {
      if (n.type === 'FunctionDeclaration') own.add(n.id.name);
      for (const d of n.declarations ?? []) if (d.id.type === 'Identifier') own.add(d.id.name);
    }
    const queue = [...this.info.module.imports];
    for (const [local, ref] of queue) {
      if (own.has(local) || this.fns.has(local) || this.consts.has(local)) continue;
      const found = this.project.find(ref.module, ref.name);
      if (!found) continue;
      const entry = { node: found.node, ann: found.ann, decl: found.decl, foreign: found.module };
      (found.constant ? this.consts : this.fns).set(local, entry);
      walk(found.node, (x) => {
        if (x.type !== 'Identifier') return;
        const dep = found.module.decls.has(x.name) ? { module: found.module, name: x.name } : found.module.imports.get(x.name);
        if (dep) queue.push([x.name, dep]);
      });
    }
  }
  /** Translates code of another module: its names, its source for gaps, none of this component's state. */
  within(module, f) {
    if (!module) return f();
    const keys = ['code', 'file', 'state', 'props', 'derived'];
    const saved = Object.fromEntries(keys.map((k) => [k, this[k]]));
    const scope = this.types.scope;
    Object.assign(this, { code: module.code, file: path.relative(this.project.root, module.file), state: new Map(), props: new Map(), derived: new Map() });
    this.types.scope = module.scope;
    try { return f(); } finally { Object.assign(this, saved); this.types.scope = scope; }
  }

  analyse() {
    const { script } = this.info.parsed;
    this.importCode();
    const rest = [];
    for (let node of script) {
      if (node.type === 'ExportNamedDeclaration' && node.declaration) node = node.declaration;
      if (node.type === 'TSEnumDeclaration' && !Types.enumOf(node)) { this.top.push(this.gap(node, 'type', 'computed enum is not converted', 'high', 'State')); continue; }
      if (node.type === 'ImportDeclaration' || node.type.startsWith('TS')) continue;
      if (node.type === 'FunctionDeclaration') { this.fns.set(node.id.name, { node }); continue; }
      if (node.type === 'VariableDeclaration') {
        for (const d of node.declarations) this.declare(d, node);
        continue;
      }
      const c = node.expression && unwrap(node.expression);
      const name = c?.callee?.name ?? c?.callee?.object?.name;
      if (name === '$effect' || ['onMount', 'onDestroy', 'beforeNavigate', 'afterNavigate', 'afterUpdate', 'beforeUpdate', 'setContext'].includes(name)) rest.push([node, 'effect', `\`${name}\` runs side effects; write it as a Blood effect or an explicit message`]);
      else rest.push([node, 'effect', 'top-level statement is not run']);
    }
    for (const node of this.info.parsed.module) if (node.type !== 'ImportDeclaration' && !/^TS(Interface|TypeAlias)/.test(node.declaration?.type ?? node.type)) rest.push([node, 'state', '<script module> code is not converted']);
    for (const [node, kind, note] of rest) this.top.push(this.gap(node, kind, note, 'high', 'State'));
  }
  declare(d, node) {
    const init = d.init && unwrap(d.init);
    const rune = init?.type === 'CallExpression' ? (init.callee.name ?? `${init.callee.object?.name}.${init.callee.property?.name}`) : '';
    if (rune === '$props') return this.declareProps(d);
    if (d.id.type !== 'Identifier') return this.top.push(this.gap(node, 'expr', 'destructuring declaration', 'high', 'State'));
    const name = d.id.name;
    const ann = d.id.typeAnnotation ?? init?.typeArguments?.params?.[0];
    if (rune === '$state' || rune === '$state.raw') return this.declareState(name, ann, init.arguments[0], node);
    if (rune === '$derived' || rune === '$derived.by') return void this.derived.set(name, { node: init.arguments[0], by: rune === '$derived.by', ann, decl: node });
    if (init?.type === 'ArrowFunctionExpression' || init?.type === 'FunctionExpression') return void this.fns.set(name, { node: init });
    if (init && Types.enumOf(init)) return;
    if (rune.startsWith('$')) return this.top.push(this.gap(node, 'state', `rune ${rune} is not supported`, 'high', 'State'));
    if (node.kind === 'let' && this.isWritten(name)) return this.declareState(name, ann, init, node);
    this.consts.set(name, { node: init, ann, decl: node });
  }
  isWritten(name) {
    let hit = false;
    const see = (n) => {
      const t = n.type === 'AssignmentExpression' ? n.left : n.type === 'UpdateExpression' ? n.argument : n.type === 'BindDirective' ? n.expression : null;
      let r = t;
      while (r?.object) r = r.object;
      if (r?.name === name) hit = true;
    };
    this.info.parsed.script.forEach((n) => walk(n, see));
    walk(this.info.parsed.ast.fragment, see);
    return hit;
  }
  declareState(name, ann, init, node) {
    let t = ann ? this.types.fromTs(ann, pascal(name)) : null, code = null;
    if (t?.k === 'unknown') t = null;
    const out = this.top;
    this.attempt(out, node, null, () => {
      const i = init && unwrap(init);
      if (!t || t.k === 'unknown') t = this.synth(name, i) ?? null;
      if (!i) return;
      const r = expr(i, this.cx({ constant: true }), t ?? undefined);
      t ??= r.t;
      if (t.k === 'opt' && same(r.t, t.e)) code = `.Some(${r.code})`;
      else if (!same(r.t, t)) throw new Gap('type', `initial value of \`${name}\` does not match its type`);
      else code = r.code;
    }, 'State');
    if (!t || t.k === 'unknown' || t.k === 'fn') { out.push(this.gap(node, 'type', `cannot tell the type of state \`${name}\`; assumed str`, 'high', 'State')); t = STR; code = null; }
    this.state.set(name, { t, init: code ?? defaultOf(t) });
  }
  synth(name, i) {
    const lit = (o) => o?.type === 'ObjectExpression' && o.properties.every((p) => p.type === 'Property' && ['string', 'number', 'boolean'].includes(typeof p.value.value));
    const members = (o) => o.properties.map((p) => ({ type: 'TSPropertySignature', key: p.key, typeAnnotation: { type: { string: 'TSStringKeyword', number: 'TSNumberKeyword', boolean: 'TSBooleanKeyword' }[typeof p.value.value] } }));
    if (lit(i)) return this.types.struct(pascal(this.ns + '_' + name), members(i));
    if (i?.type === 'ArrayExpression' && i.elements.length && i.elements.every(lit)) return vec(this.types.struct(pascal(this.ns + '_' + name), members(i.elements[0])));
    return null;
  }
  declareProps(d) {
    if (d.id.type !== 'ObjectPattern') return this.top.push(this.gap(d, 'state', '$props() without destructuring', 'high', 'State'));
    let members = [];
    const ann = d.id.typeAnnotation?.typeAnnotation;
    if (ann) members = this.types.membersOf(ann) ?? [];
    for (const p of d.id.properties) {
      if (p.type === 'RestElement') { this.top.push(this.gap(d, 'component', 'rest props are dropped', 'high', 'Props')); continue; }
      const name = p.key.name ?? p.key.value;
      const local = p.value.type === 'AssignmentPattern' ? p.value.left.name : p.value.name;
      let dflt = p.value.type === 'AssignmentPattern' ? unwrap(p.value.right) : null;
      if (dflt?.callee?.name === '$bindable') dflt = dflt.arguments[0] ?? null;
      if (name === 'children') { this.childrenName = local; continue; }
      const m = members.find((x) => (x.key?.name ?? x.key?.value) === name);
      let t = m ? this.types.fromTs(m.typeAnnotation, pascal(this.ns + '_' + name)) : UNKNOWN;
      if (t.k === 'fn' && t.snippet) { this.top.push(this.gap(d, 'component', `snippet prop \`${name}\` is not supported`, 'high', 'Props')); continue; }
      if (t.k === 'fn' || (t.k === 'unknown' && /^on[a-z]/.test(name))) { this.props.set(local, { name, t: { k: 'fn', params: t.params ?? [] }, callback: true }); continue; }
      if (m?.optional && !dflt && t.k !== 'opt' && t.k !== 'unknown') t = { k: 'opt', e: t };
      let code = null;
      if (dflt) this.attempt(this.top, d, null, () => {
        const r = expr(dflt, this.cx({ constant: true }), t.k === 'unknown' ? undefined : t);
        if (t.k === 'unknown') t = r.t;
        if (!same(r.t, t) && !(t.k === 'opt' && same(r.t, t.e))) throw new Gap('type', `default of \`${name}\` does not match its type`);
        code = t.k === 'opt' && same(r.t, t.e) ? `.Some(${r.code})` : r.code;
      }, 'Props');
      if (t.k === 'unknown') { this.top.push(this.gap(d, 'type', `prop \`${name}\` has no usable type; assumed str`, 'high', 'Props')); t = STR; }
      this.props.set(local, { name, t, init: code ?? defaultOf(t) });
    }
  }

  // ---------- names ----------
  cx(opts = {}) {
    const env = opts.env ?? new Map();
    const cx = {
      types: this.types, locals: new Map(), env, opts,
      lookup: (n) => {
        if (cx.locals.has(n)) return cx.locals.get(n);
        if (env.has(n)) return env.get(n);
        if (opts.constant) return null;
        if (this.state.has(n)) return { code: `s.${ident(n)}`, t: this.state.get(n).t, place: true };
        const p = this.props.get(n);
        if (p && !p.callback) return { code: `p.${ident(p.name)}`, t: p.t, place: true };
        if (this.derived.has(n)) return { code: `d_${ident(n)}(s, p)`, t: this.derivedType(n) };
        if (this.consts.has(n)) return { code: `c_${ident(n)}()`, t: this.constType(n) };
        return null;
      },
      special: (node) => {
        const narrowed = node.type === 'MemberExpression' && env.get(pathOf(node));
        if (narrowed) return narrowed;
        if (node.type === 'MemberExpression' && node.property.name === 'pathname' && node.object.property?.name === 'url' && ['page', '$page'].includes(node.object.object.name)) {
          this.usesPath = true;
          return { code: 'p.path_', t: STR, place: true };
        }
        return null;
      },
      callFn: (name, args) => {
        if (!this.fns.has(name) || opts.constant) return null;
        const f = this.func(name, args, cx);
        if (f.mutates || !f.ret) throw new Gap('expr', `\`${name}\` cannot be used as a pure expression`);
        return { code: `f_${ident(name)}(s, p${f.args.map((a) => ', ' + a).join('')})`, t: f.ret };
      },
      note: (node, text) => this.gap(node, 'expr', text, 'low', 'on'),
      assignable: (n) => cx.locals.has(n) || env.get(n)?.writable || (opts.mutable && !env.has(n) && this.state.has(n)),
      isEvent: (n) => n === opts.event,
      runFn: (name, args) => {
        if (!opts.mutable || !this.fns.has(name)) return null;
        const f = this.func(name, args, cx);
        // Arguments are copied first: they may borrow from the state being mutated.
        const temps = f.args.map((a, i) => `let a${i}_${name}: ${typeText(this.fns.get(name).types[i])} = ${a}`);
        const call = `f_${ident(name)}(${f.mutates ? 'mut s' : 's'}, p${f.args.map((_, i) => `, a${i}_${name}`).join('')})`;
        return [...temps, f.ret ? `let _ = ${call}` : call];
      },
    };
    return cx;
  }
  derivedType(n) { return this.helper(this.derived.get(n), `d_${ident(n)}`, n).t; }
  constType(n) { const c = this.consts.get(n); return this.within(c.foreign, () => this.helper(c, `c_${ident(n)}`, n, true)).t; }
  helper(d, fname, name, constant = false) {
    if (d.t) return d;
    if (d.busy) throw new Gap('expr', `\`${name}\` depends on itself`);
    d.busy = true;
    let t = d.ann ? this.types.fromTs(d.ann, pascal(name)) : null, body = null;
    if (t?.k === 'unknown') t = null;
    const out = [];
    this.attempt(out, d.decl, null, () => {
      let node = d.node;
      if (d.by) {
        const b = node.body;
        if (b.type !== 'BlockStatement') node = b;
        else if (b.body.length === 1 && b.body[0].type === 'ReturnStatement') node = b.body[0].argument;
        else throw new Gap('expr', '$derived.by with several statements');
      }
      const r = expr(node, this.cx({ constant }), t ?? undefined);
      t ??= r.t;
      const wrapIt = t.k === 'opt' && same(r.t, t.e);
      if (!wrapIt && !same(r.t, t)) throw new Gap('type', `\`${name}\` does not match its declared type`);
      body = wrapIt ? `.Some(${own(r)})` : own(r);
    }, fname);
    d.t = t && t.k !== 'unknown' ? t : STR;
    this.helpers.push(`fn ${fname}(${constant ? '' : 's: State, p: Props'}) -> ${typeText(d.t)} {\n${indent([...out, body ?? defaultOf(d.t)]).join('\n')}\n}`);
    d.busy = false;
    return d;
  }
  /** A local function as `fn f_name(..)`; returns the call's argument codes too. */
  func(name, argNodes, callerCx) {
    const f = this.fns.get(name);
    const { node } = f;
    if (node.async) throw new Gap('async', `\`${name}\` is async`);
    if (node.params.length !== argNodes.length || node.params.some((p) => p.type !== 'Identifier')) throw new Gap('expr', `unsupported parameters of \`${name}\``);
    const annotated = (p) => (p.typeAnnotation ? this.within(f.foreign, () => this.types.fromTs(p.typeAnnotation)) : undefined);
    const vals = argNodes.map((a, i) => expr(a, callerCx, annotated(node.params[i])));
    if (!f.done) this.within(f.foreign, () => {
      if (f.busy) throw new Gap('expr', `\`${name}\` is recursive`);
      f.busy = true;
      try {
        const types = node.params.map((p, i) => (p.typeAnnotation ? this.types.fromTs(p.typeAnnotation) : vals[i].t));
        const env = new Map(node.params.map((p, i) => [p.name, { code: local(p.name), t: types[i], place: true }]));
        const mutates = this.mutates(node, new Set());
        const declared = node.returnType && this.types.fromTs(node.returnType);
        const returns = { t: declared && declared.k !== 'unknown' ? declared : null };
        const cx = this.cx({ env, mutable: mutates });
        cx.returns = returns;
        const body = node.body.type === 'BlockStatement' ? node.body.body : [{ type: 'ReturnStatement', argument: node.body }];
        // A concise arrow body that only has effects returns nothing.
        const concise = node.body.type !== 'BlockStatement' && mutates;
        const lines = this.statements(concise ? [{ type: 'ExpressionStatement', expression: node.body, start: node.body.start, end: node.body.end }] : body, cx, `f_${ident(name)}`);
        const ret = returns.t && returns.t.k !== 'unknown' ? returns.t : null;
        if (ret) lines.push(defaultOf(ret));
        const params = node.params.map((p, i) => `, ${local(p.name)}: ${typeText(types[i])}`).join('');
        this.helpers.push(`fn f_${ident(name)}(${mutates ? 'mut ' : ''}s: State, p: Props${params})${ret ? ' -> ' + typeText(ret) : ''} {\n${indent(lines).join('\n')}\n}`);
        Object.assign(f, { done: true, mutates, ret, types });
      } finally { f.busy = false; }
    });
    vals.forEach((v, i) => { if (!same(v.t, f.types[i])) throw new Gap('type', `argument ${i + 1} of \`${name}\` has another type`); });
    return { mutates: f.mutates, ret: f.ret, args: vals.map(own) };
  }
  mutates(node, seen) {
    let hit = false;
    walk(node, (n) => {
      const t = n.type === 'AssignmentExpression' ? n.left : n.type === 'UpdateExpression' ? n.argument : n.type === 'CallExpression' && ['push', 'splice', 'unshift'].includes(n.callee.property?.name) ? n.callee.object : null;
      let r = t;
      while (r?.object) r = r.object;
      if (r && this.state.has(r.name)) hit = true;
      const c = n.type === 'CallExpression' && n.callee.name;
      if (c && this.fns.has(c) && !seen.has(c)) { seen.add(c); hit ||= this.mutates(this.fns.get(c).node, seen); }
    });
    return hit;
  }
  /** Statements up to the first one that cannot be converted. */
  statements(nodes, cx, fn) {
    const out = [];
    for (const n of nodes) {
      try { out.push(...stmt(n, cx)); } catch (e) {
        if (!(e instanceof Gap)) throw e;
        out.push(this.gap(n, e.kind, e.message, e.severity, fn));
        break;
      }
    }
    return out;
  }

  // ---------- handlers ----------
  callbackName(name) { const p = this.props.get(name); return p?.callback ? p : null; }
  outName(p) { return 'Out' + pascal(p.name); }
  /** A handler as {params, body:[statements]}. */
  handler(node) {
    node = unwrap(node);
    if (['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration'].includes(node?.type)) {
      if (node.async) throw new Gap('async', 'async event handler');
      const body = node.body.type === 'BlockStatement' ? node.body.body : [{ type: 'ExpressionStatement', expression: node.body, start: node.body.start, end: node.body.end }];
      return { params: node.params, body };
    }
    if (node?.type === 'Identifier' && this.fns.has(node.name)) return this.handler(this.fns.get(node.name).node);
    const cb = node?.type === 'Identifier' && this.callbackName(node.name);
    if (cb) {
      const params = cb.t.params.map((_, i) => ({ type: 'Identifier', name: `a${i}` }));
      return { params, body: [{ type: 'ExpressionStatement', expression: { type: 'CallExpression', callee: node, arguments: params } }] };
    }
    throw new Gap('event', 'handler is not a local function or arrow');
  }
  /** Handlers that only send something upwards become a message built in the view. */
  upward(h, env) {
    if (h.body.length !== 1) return null;
    const c = h.body[0].expression && unwrap(h.body[0].expression);
    if (!c) return null;
    if (isDarkToggle(c)) { this.bubbles.add('OutDark'); return '.OutDark'; }
    if (c.type !== 'CallExpression' || c.callee.type !== 'Identifier') return null;
    const cx = this.cx({ env });
    if (c.callee.name === 'goto') {
      const v = expr(c.arguments[0], cx, STR);
      this.bubbles.add('OutGo');
      return `.OutGo(${own(v)})`;
    }
    const cb = this.callbackName(c.callee.name);
    if (cb) {
      const vals = c.arguments.map((a, i) => expr(a, cx, cb.t.params[i]));
      const types = cb.t.params.length === vals.length && cb.t.params.every((t) => t.k !== 'unknown') ? cb.t.params : vals.map((v) => v.t);
      if (vals.some((v, i) => !same(v.t, types[i]))) throw new Gap('type', `arguments of \`${cb.name}\``);
      const before = this.outs.get(this.outName(cb));
      if (before && (before.length !== types.length || before.some((t, i) => !same(t, types[i])))) throw new Gap('event', `\`${cb.name}\` is called with different arguments`);
      this.outs.set(this.outName(cb), types);
      return vals.length ? `.${this.outName(cb)}(${vals.map(own).join(', ')})` : `.${this.outName(cb)}`;
    }
    // A local function that only forwards to a callback is inlined.
    const fn = this.fns.get(c.callee.name)?.node;
    if (fn && !fn.async && fn.params.length === c.arguments.length) {
      const inner = this.handler(fn);
      if (inner.body.length === 1 && this.callbackName(inner.body[0].expression?.callee?.name)) {
        const next = new Map(env);
        fn.params.forEach((p, i) => { const v = expr(c.arguments[i], cx); next.set(p.name, { code: v.code, t: v.t, place: v.place }); });
        return this.upward(inner, next);
      }
    }
    return null;
  }
  /** Environment for an arm of `on`: loop variables are rebuilt from what the message carries. */
  armEnv(ctx) {
    const env = new Map(), guards = [], used = [];
    for (const L of ctx.loops) {
      used.push(L);
      if (L.direct) {
        const srcCx = this.cx({ env, mutable: true });
        const src = expr(L.srcNode, srcCx);
        guards.push(`${L.cap} < ${src.code}.len()`);
        if (L.item) env.set(L.item, { code: `${src.code}[${L.cap}]`, t: L.t, place: true, writable: true });
        if (L.index) env.set(L.index, { code: `${L.cap}.to_f64()`, t: F64 });
      } else {
        if (L.item) env.set(L.item, { code: L.cap, t: L.t, place: true });
        if (L.index) env.set(L.index, { code: `${L.cap}_at.to_f64()`, t: F64 });
      }
    }
    return { env, guards, used };
  }
  /** Which loop variables an arm really mentions. */
  captures(ctx, nodes) {
    const names = new Set();
    nodes.forEach((n) => walk(n, (x) => x.type === 'Identifier' && names.add(x.name)));
    let need = -1;
    ctx.loops.forEach((L, i) => { if (names.has(L.item) || names.has(L.index)) need = i; });
    // An item of a loop needs every outer loop its source is read from.
    return ctx.loops.slice(0, need + 1);
  }
  capFields(loops) {
    return loops.flatMap((L) => (L.direct ? [[L.cap, 'u64', L.ix]] : [[L.cap, typeText(L.t), L.viewItem], ...(L.index ? [[`${L.cap}_at`, 'u64', L.ix]] : [])]));
  }
  variant(name, fields) {
    if (!fields.length) return `.${name}`;
    return `.${name} { ${fields.map(([n, , v]) => `${n}: ${v}`).join(', ')} }`;
  }
  /** Returns the Blood message expression (without wrap) for a DOM handler. */
  event(node, ctx, payload, out) {
    const h = this.handler(node);
    const env = new Map(ctx.env);
    const event = h.params[0]?.name;
    const special = (base) => (n, ...a) => {
      if (n.type === 'MemberExpression' && ['value', 'checked'].includes(n.property.name) && ['target', 'currentTarget'].includes(n.object.property?.name) && n.object.object.name === event && payload)
        return { code: payload.name, t: payload.t, place: true };
      return base(n, ...a);
    };
    if (payload && h.params[0] && this.callbackName(unwrap(node).name)) env.set('a0', { code: payload.name, t: payload.t, place: true });
    const up = this.upward(h, env);
    if (up) return up;
    const loops = this.captures(ctx, h.body);
    const arm = this.armEnv({ ...ctx, loops });
    const cx = this.cx({ env: new Map([...inOnScope(ctx.env), ...arm.env]), mutable: true, event });
    cx.special = special(cx.special);
    const name = `E${this.msgs.length}`;
    const fields = [...this.capFields(loops), ...(payload ? [[payload.name, typeText(payload.t), `move ${payload.name}`]] : [])];
    const single = payload && !loops.length;
    const entry = { decl: single ? `${name}(${typeText(payload.t)})` : fields.length ? `${name} { ${fields.map(([n, t]) => `${n}: ${t}`).join(', ')} }` : name };
    this.msgs.push(entry);
    let body = this.statements(h.body, cx, 'on');
    if (arm.guards.length) body = [`if ${arm.guards.join(' && ')} {`, ...indent(body), '}'];
    const pat = single ? `.${name}(${payload.name})` : fields.length ? `.${name} { ${fields.map((f) => f[0]).join(', ')} }` : `.${name}`;
    entry.arm = [`${pat} => {`, ...indent(body), '}'];
    return single ? `.${name}(move ${payload.name})` : this.variant(name, fields);
  }
  send(el, name, ctx, out, payload) {
    const a = attr(el, name) ?? attr(el, 'on' + name.slice(2));
    const on = el.attributes.find((x) => x.type === 'OnDirective' && 'on' + x.name === name);
    const node = a ? value(a) : on?.expression;
    if (!node) return null;
    return this.attempt(out, a ?? on, null, () => this.event(node, ctx, payload, out), 'on');
  }

  // ---------- styles ----------
  classInfo(el, ctx, out) {
    const fixed = new Set(), conds = [];
    const add = (s, cond) => String(s).split(/\s+/).filter(Boolean).forEach((c) => (cond ? conds.push({ cond, classes: [c] }) : fixed.add(c)));
    const visit = (n, cond) => {
      n = unwrap(n);
      const both = (c) => (cond ? `${cond} && ${c}` : c);
      if (typeof n === 'string') return add(n, cond);
      if (n.type === 'Literal') return typeof n.value === 'string' ? add(n.value, cond) : undefined;
      if (n.type === 'TemplateLiteral') { n.quasis.forEach((q) => add(q.value.cooked, cond)); n.expressions.forEach((e) => visit(e, cond)); return; }
      if (n.type === 'ArrayExpression') return n.elements.forEach((e) => visit(e, cond));
      if (n.type === 'ObjectExpression') return n.properties.forEach((p) => visit({ type: 'LogicalExpression', operator: '&&', left: p.value, right: { type: 'Literal', value: p.key.value ?? p.key.name } }, cond));
      if (n.type === 'CallExpression' && ['cn', 'clsx', 'twMerge'].includes(n.callee.name)) return n.arguments.forEach((e) => visit(e, cond));
      if (n.type === 'ConditionalExpression' || (n.type === 'LogicalExpression' && n.operator === '&&')) {
        const c = this.attempt(out, n, null, () => truthy(expr(n.test ?? n.left, this.cx({ env: ctx.env }))));
        if (c === null) return;
        visit(n.consequent ?? n.right, both(`(${c})`));
        if (n.alternate) visit(n.alternate, both(`!(${c})`));
        return;
      }
      out.push(this.gap(n, 'style', 'class list built at run time is not applied', 'low'));
    };
    const a = attr(el, 'class');
    if (a && a.value !== true) for (const p of Array.isArray(a.value) ? a.value : [a.value]) visit(p.type === 'Text' ? p.data : p.expression, null);
    for (const d of el.attributes) if (d.type === 'ClassDirective') {
      const c = this.attempt(out, d, null, () => truthy(expr(d.expression, this.cx({ env: ctx.env }))));
      if (c !== null) conds.push({ cond: c, classes: [d.name] });
    }
    const merged = new Map();
    for (const c of conds) merged.has(c.cond) ? merged.get(c.cond).push(...c.classes) : merged.set(c.cond, [...c.classes]);
    return { fixed, conds: [...merged].map(([cond, classes]) => ({ cond, classes })) };
  }
  /** Resolves an element's style; returns {st, meta, ref, inh, chain, overlays}. */
  style(el, ctx, out, extra = {}) {
    const tag = el.name, { fixed, conds } = this.classInfo(el, ctx, out);
    const chain = [...ctx.chain, { tag, classes: fixed }];
    const sa = value(attr(el, 'style'));
    let inline = typeof sa === 'string' ? inlineDecls(sa) : [];
    if (sa && typeof sa !== 'string') out.push(this.gap(attr(el, 'style'), 'style', 'dynamic style attribute is not applied', 'low'));
    const dyn = {};
    for (const d of el.attributes) if (d.type === 'StyleDirective') {
      const parts = d.value === true ? [] : Array.isArray(d.value) ? d.value : [d.value];
      if (parts.length === 1 && parts[0].type === 'Text') inline.push({ property: d.name, value: parts[0].data });
      else out.push(this.gap(d, 'style', `style:${d.name} is not applied`, 'low'));
    }
    const rules = this.project.rulesFor(this);
    const run = (env, classes) => resolve([...chain.slice(0, -1), { tag, classes: classes ?? fixed }], rules, inline, this.project.theme, env);
    const base = run({});
    const bad = new Set(base.bad);
    const names = [...fixed, ...conds.flatMap((c) => c.classes)];
    const media = [];
    const widths = [...new Set([...names.flatMap((c) => c.split(':').slice(0, -1).map((v) => BREAKPOINTS[v]).filter(Boolean)), ...rules.filter((r) => r.min && r.parts.at(-1).classes.every((c) => fixed.has(c)) && (!r.parts.at(-1).tag || r.parts.at(-1).tag === tag)).map((r) => r.min)])].sort((a, b) => a - b);
    for (const w of widths) media.push({ cond: `kit.width(mut v) >= ${float(w)}`, env: { width: w }, classes: fixed });
    if (names.some((c) => c.startsWith('dark:')) || rules.some((r) => r.dark)) media.push({ cond: 'th.dark', env: { dark: true }, classes: fixed });
    const dis = attr(el, 'disabled');
    if (dis && (names.some((c) => c.startsWith('disabled:')) || rules.some((r) => r.disabled))) {
      const c = dis.value === true ? 'true' : this.attempt(out, dis, 'false', () => truthy(expr(asNode(value(dis)), this.cx({ env: ctx.env }))));
      media.push({ cond: c, env: { disabled: true }, classes: fixed });
    }
    const overlays = [];
    let prev = base.st;
    for (const m of [...media, ...conds.map((c) => ({ cond: c.cond, env: {}, classes: new Set([...fixed, ...c.classes]) }))]) {
      const r = run(m.env, m.classes);
      r.bad.forEach((b) => bad.add(b));
      const from = m.env.width ? prev : base.st;
      const diff = Object.fromEntries(Object.entries(r.st).filter(([k, v]) => from[k] !== v));
      if (m.env.width) prev = r.st;
      for (const k of Object.keys(diff)) if (k.startsWith('_') && !['_display', '_cols', '_dir'].includes(k)) out.push(this.gap(el, 'style', `conditional ${k.slice(1)} is not applied`, 'low'));
      if (Object.keys(diff).length) overlays.push({ cond: m.cond, diff });
    }
    if (bad.size) out.push(this.gap(el, 'style', `not representable in kit: ${[...bad].join(', ')}`, 'low'));
    const st = { ...(this.project.tailwind && /^h[1-6]$/.test(tag) ? {} : TAG_STYLE[tag]), ...base.st, ...extra };
    if (st._leading) st.line = float(+(st._leading * parseFloat(st.size ?? ctx.inh.size ?? '16')).toFixed(2));
    return { st, chain, overlays, dyn };
  }
  /** Declares the style variables and returns the expression to use plus inherited values. */
  finish(S, ctx, out, text) {
    const own_ = Object.fromEntries(INHERITED.filter((k) => S.st[k] !== undefined).map((k) => [k, S.st[k]]));
    const inh = { ...ctx.inh, ...own_ };
    const over = S.overlays.filter((o) => Object.keys(o.diff).some((k) => !k.startsWith('_')));
    const changing = INHERITED.filter((k) => over.some((o) => k in o.diff));
    const full = text ? { ...inh, ...S.st } : { ...S.st };
    for (const k of changing) full[k] ??= inh[k] ?? DEFAULTS[k];
    let ref = literal(full);
    if (!over.length) return { ref, inh };
    let name = `st${++this.n}`;
    out.push(`let ${name} = ${ref}`);
    over.forEach((o, i) => {
      const next = `${name.replace(/[a-z]$/, '')}${String.fromCharCode(97 + i)}`;
      const f = Object.entries(o.diff).filter(([k]) => !k.startsWith('_')).map(([k, v]) => `${k}: ${v}`).join(', ');
      out.push(`let ${next} = if ${o.cond} { kit.Style { ${f}, ..${name} } } else { ${name} }`);
      name = next;
    });
    for (const k of changing) inh[k] = `${name}.${k}`;
    return { ref: name, inh };
  }

  key(ctx) {
    const base = `${this.ns}:${++this.n}`;
    return `"${ctx.root ? '${p.k_}' : ''}${base}${ctx.suffix}"`;
  }

  // ---------- markup ----------
  isText(n) {
    if (n.type === 'Text' || n.type === 'ExpressionTag' || n.type === 'Comment') return true;
    return n.type === 'RegularElement' && PLAIN_INLINE.has(n.name) && !n.attributes.length && !TAG_STYLE[n.name] && n.fragment.nodes.every((c) => this.isText(c));
  }
  textValue(nodes, ctx, out) {
    const parts = [];
    const visit = (list) => {
      for (const n of list) {
        if (n.type === 'Text') parts.push({ lit: n.data.replace(/\s+/g, ' ') });
        else if (n.type === 'RegularElement') { this.audit(n, out); visit(n.fragment.nodes); }
        else if (n.type === 'ExpressionTag') {
          const v = this.attempt(out, n, null, () => {
            const r = expr(n.expression, this.cx({ env: ctx.env }));
            return { r, text: asText(r) };
          });
          if (v) parts.push({ code: v.text, plain: v.r.t.k === 'str' });
        }
      }
    };
    visit(nodes);
    if (parts[0]?.lit !== undefined) parts[0].lit = parts[0].lit.trimStart();
    if (parts.at(-1)?.lit !== undefined) parts.at(-1).lit = parts.at(-1).lit.trimEnd();
    const live = parts.filter((p) => p.code !== undefined || p.lit);
    if (live.length === 1 && live[0].plain) return live[0].code;
    return '"' + live.map((p) => (p.lit !== undefined ? str(p.lit).slice(1, -1) : '${' + p.code + '}')).join('') + '"';
  }
  emitText(nodes, ctx, out) {
    if (nodes.every((n) => blank(n))) return;
    const t = this.textValue(nodes, ctx, out);
    if (t === '""') return;
    const st = { ...ctx.inh, ...(ctx.inh.text && ctx.inh.text !== '.Start' && ctx.dir === 'col' ? { w: '.Fill' } : {}) };
    out.push(`kit.text(mut v, ${this.key(ctx)}, ${t}, ${literal(st)})`);
  }
  nodes(list, ctx) {
    const out = [];
    let run = [];
    const flush = () => { if (run.length) this.emitText(run, ctx, out); run = []; };
    const local = { ...ctx, env: new Map(ctx.env) };
    for (const n of list) if (n.type === 'SnippetBlock') this.snippets.set(n.expression.name, n);
    for (const n of list) {
      if (this.isText(n)) { run.push(n); continue; }
      flush();
      this.node(n, local, out);
    }
    flush();
    return out;
  }
  node(n, ctx, out) {
    switch (n.type) {
      case 'RegularElement': return this.element(n, ctx, out);
      case 'Component': return this.component(n, ctx, out);
      case 'IfBlock': return this.ifBlock(n, ctx, out);
      case 'EachBlock': return this.each(n, ctx, out);
      case 'RenderTag': return this.render(n, ctx, out);
      case 'SnippetBlock': return;
      case 'SvelteHead': return void out.push(this.gap(n, 'asset', '<svelte:head> (title, meta) is not applied', 'low'));
      case 'KeyBlock':
        out.push(this.gap(n, 'state', '{#key} does not reset its content when the key changes', 'high'));
        return void out.push(...this.nodes(n.fragment.nodes, ctx));
      case 'SvelteBoundary':
        out.push(this.gap(n, 'component', '<svelte:boundary> error handling is dropped', 'high'));
        return void out.push(...this.nodes(n.fragment.nodes, ctx));
      case 'ConstTag': {
        const d = n.declaration.declarations[0];
        const v = this.attempt(out, n, null, () => expr(d.init, this.cx({ env: ctx.env })));
        if (!d.id.name) out.push(this.gap(n, 'expr', 'destructuring {@const} is not supported'));
        if (v && d.id.name) { const name = local(d.id.name); out.push(`let ${name} = ${own(v)}`); ctx.env.set(d.id.name, { code: name, t: v.t, place: true, view: true }); }
        return;
      }
      default: {
        const kind = n.type === 'AwaitBlock' ? 'async' : n.type === 'HtmlTag' ? 'asset' : n.type.startsWith('Svelte') ? 'event' : 'expr';
        const c = this.gap(n, kind, `${n.type} is not supported`, 'high');
        out.push(c);
        if (!['SvelteWindow', 'SvelteDocument', 'SvelteBody'].includes(n.type)) out.push(this.todo(ctx, c, n.type));
      }
    }
  }
  todo(ctx, comment, what) { return `kit.todo(mut v, ${this.key(ctx)}, ${str(`${comment.match(/SB-\d+/)[0]} ${what}`)})`; }
  missing(n, ctx, out, kind, note, severity = 'high', what = note) {
    const c = this.gap(n, kind, note, severity);
    out.push(c, this.todo(ctx, c, what));
  }

  ifBlock(n, ctx, out) {
    const env = new Map(ctx.env), pre = [];
    let test = unwrap(n.test), c = 'false';
    this.attempt(pre, n.test, null, () => {
      const r = expr(test, this.cx({ env: ctx.env }));
      c = truthy(r);
      const conjuncts = (n) => (n.type === 'LogicalExpression' && n.operator === '&&' ? [...conjuncts(n.left), ...conjuncts(n.right)] : [n]);
      for (let id of conjuncts(test)) {
        if (id.type === 'BinaryExpression' && id.operator.startsWith('!=')) id = id.left;
        const path = pathOf(id);
        if (!path) continue;
        let v;
        try { v = expr(id, this.cx({ env })); } catch (e) { if (e instanceof Gap) continue; throw e; }
        if (v.t.k !== 'opt') continue;
        const name = `${ident(path.replace(/\./g, '_'))}_v${++this.n}`;
        pre.push(`let ${name} = ${own(v)} ?? ${defaultOf(v.t.e)}`);
        env.set(path, { code: name, t: v.t.e, place: true, view: true });
      }
    });
    out.push(...pre, `if (${c}) {`, ...indent(this.nodes(n.consequent.nodes, { ...ctx, env })));
    if (n.alternate) out.push('} else {', ...indent(this.nodes(n.alternate.nodes, ctx)));
    out.push('}');
  }

  loop(n, ctx, out) {
    let src;
    const ok = this.attempt(out, n.expression, false, () => {
      src = expr(n.expression, this.cx({ env: ctx.env }));
      if (src.t.k !== 'vec') throw new Gap('expr', '{#each} over something that is not a known array');
      return true;
    });
    if (!ok) return null;
    const depth = ctx.loops.length;
    const ix = `i${depth || ''}`;
    let base = unwrap(n.expression);
    while (base.type === 'MemberExpression' && !base.computed) base = base.object;
    const outer = ctx.loops.find((L) => L.item === base.name);
    const direct = src.place && ((this.state.has(base.name) && !ctx.env.has(base.name)) || !!outer?.direct);
    let code = src.code;
    if (!src.place) { code = `l${++this.loopN}`; out.push(`let ${code} = ${src.code}`); }
    const env = new Map(ctx.env);
    const item = n.context?.type === 'Identifier' ? n.context.name : null;
    if (n.context && !item) {
      if (n.context.type === 'ObjectPattern' && src.t.e.k === 'struct') {
        for (const p of n.context.properties) {
          const t = this.types.structs.get(src.t.e.n).get(ident(p.key.name));
          if (t && p.value.name) env.set(p.value.name, { code: `${code}[${ix}].${ident(p.key.name)}`, t, place: true, view: true });
        }
      } else out.push(this.gap(n.context, 'expr', 'destructured {#each} item'));
    }
    if (item) env.set(item, { code: `${code}[${ix}]`, t: src.t.e, place: true });
    if (n.index) env.set(n.index, { code: `${ix}.to_f64()`, t: F64 });
    let keyText = `\${${ix}}`;
    if (n.key) {
      try {
        const k = expr(n.key, this.cx({ env }));
        if (k.t.k === 'str' || k.t.k === 'f64') keyText = '${' + asText(k) + '}';
      } catch (e) { if (!(e instanceof Gap)) throw e; }
    }
    const L = { item, index: n.index, t: src.t.e, direct, srcNode: n.expression, ix, cap: direct ? ix : local(item ?? `it${depth}`), viewItem: `${code}[${ix}].clone()` };
    return { src: code, ix, ctx: { ...ctx, env, loops: [...ctx.loops, L], suffix: `${ctx.suffix}_${keyText}` } };
  }
  each(n, ctx, out) {
    const l = this.loop(n, ctx, out);
    if (!l) return this.missing(n, ctx, out, 'expr', 'list could not be converted', 'high', 'each');
    const body = this.nodes(n.body.nodes, l.ctx);
    const loop = [`for ${l.ix} in 0..${l.src}.len() {`, ...indent(body), '}'];
    if (n.fallback) out.push(`if ${l.src}.len() == 0 {`, ...indent(this.nodes(n.fallback.nodes, ctx)), '} else {', ...indent(loop), '}');
    else out.push(...loop);
  }

  render(n, ctx, out) {
    const call = unwrap(n.expression);
    const name = call.callee?.name;
    if (name && name === this.childrenName) {
      if (this.slotted) return void out.push(...this.slotted(ctx));
      this.hasChildren = true;
      out.push('children(mut v)');
      return;
    }
    const sn = this.snippets.get(name);
    if (sn && !ctx.rendering?.has(name)) {
      const env = new Map(ctx.env);
      const ok = this.attempt(out, n, false, () => {
        sn.parameters.forEach((p, i) => {
          if (p.type !== 'Identifier') throw new Gap('expr', 'destructured snippet parameter');
          const v = expr(call.arguments[i], this.cx({ env: ctx.env }));
          env.set(p.name, { code: v.code, t: v.t, place: v.place, view: true });
        });
        return true;
      });
      if (ok) return void out.push(...this.nodes(sn.body.nodes, { ...ctx, env, rendering: new Set([...(ctx.rendering ?? []), name]) }));
    }
    this.missing(n, ctx, out, 'component', `{@render ${name}} is not supported`, 'high', 'render');
  }

  audit(el, out) {
    const tag = el.name;
    if (!KNOWN_TAGS.has(tag)) out.push(this.gap(el, 'component', `<${tag}> is unknown here; only its children are drawn`, 'high'));
    if (['details', 'summary', 'dialog', 'progress', 'meter'].includes(tag)) out.push(this.gap(el, 'component', `<${tag}> behaviour is missing`, 'high'));
    if (DECORATION[tag]) out.push(this.gap(el, 'style', `${DECORATION[tag]} is not drawn`, 'low'));
    if (['ul', 'ol'].includes(tag) && !this.project.tailwind) out.push(this.gap(el, 'style', 'list markers are not drawn', 'low'));
    for (const a of el.attributes) {
      if (a.type === 'BindDirective' && !(a.name === 'value' && ['input', 'textarea', 'select'].includes(tag)) && !(a.name === 'checked' && tag === 'input')) out.push(this.gap(a, 'state', `bind:${a.name} is not supported`, 'high'));
      if (a.type === 'LetDirective') out.push(this.gap(a, 'component', `let:${a.name} is not supported`, 'high'));
      if (a.type === 'OnDirective' && a.modifiers.length) out.push(this.gap(a, 'event', `event modifiers |${a.modifiers.join('|')} are not applied`, 'high'));
      if (a.type === 'Attribute' && !HANDLED_ATTR.test(a.name)) out.push(this.gap(a, ['contenteditable', 'draggable', 'open', 'multiple', 'autofocus'].includes(a.name) ? 'component' : 'asset', `attribute ${a.name} has no effect`, BEHAVIOUR_ATTR.has(a.name) ? 'high' : 'low'));
    }
  }

  element(el, ctx, out) {
    const tag = el.name;
    this.audit(el, out);
    for (const a of el.attributes) {
      if (['TransitionDirective', 'AnimateDirective', 'UseDirective', 'AttachTag'].includes(a.type)) out.push(this.gap(a, a.type === 'UseDirective' || a.type === 'AttachTag' ? 'effect' : 'style', `${a.type} is ignored`, a.type === 'UseDirective' || a.type === 'AttachTag' ? 'high' : 'low'));
      else if (a.type === 'SpreadAttribute') out.push(this.gap(a, 'component', 'spread attributes are dropped', 'high'));
      else if ((a.type === 'Attribute' && /^on[a-z]/.test(a.name)) || a.type === 'OnDirective') {
        const ev = a.type === 'OnDirective' ? a.name : a.name.slice(2);
        const fine = ev === 'click' || (ev === 'submit' && tag === 'form') || (['input', 'change'].includes(ev) && ['input', 'textarea', 'select'].includes(tag));
        if (!fine) out.push(this.gap(a, 'event', `on${ev} has no kit equivalent`, 'high'));
      }
    }
    if (['style', 'script'].includes(tag) || attr(el, 'hidden')?.value === true) return;
    if (tag === 'br') return;
    if (tag === 'svg') return this.missing(el, ctx, out, 'asset', 'inline SVG is not drawn', 'low', 'svg');
    if (['canvas', 'video', 'audio', 'iframe', 'table'].includes(tag) && tag !== 'table') return this.missing(el, ctx, out, 'component', `<${tag}> has no kit equivalent`, 'high', tag);

    const tailwind = this.project.tailwind;
    const S = this.style(el, ctx, out);
    const { st } = S;
    const hidden = st._display === 'none';
    const showWhen = S.overlays.filter((o) => o.diff._display && (o.diff._display !== 'none') === hidden).map((o) => `(${o.cond})`);
    if (hidden && !showWhen.length) return;
    if (showWhen.length) {
      const inner = [];
      this.draw(el, ctx, inner, S, tailwind);
      out.push(`if ${hidden ? showWhen.join(' || ') : `!(${showWhen.join(' || ')})`} {`, ...indent(inner), '}');
      return;
    }
    this.draw(el, ctx, out, S, tailwind);
  }

  draw(el, ctx, out, S, tailwind) {
    const tag = el.name, { st } = S;
    const kids = el.fragment.nodes.filter((n) => !blank(n));
    // Sizes follow the parent direction.
    if (st._grow) st[ctx.dir === 'row' ? 'w' : 'h'] ??= '.Fill';
    // A flex column stretches its children; elsewhere a box is as wide as its content when it shares a row.
    if (tag === 'button' && ctx.stretch) st.w ??= '.Fill';
    const hugs = !['input', 'textarea', 'select'].includes(tag) && (ctx.dir === 'row' || ctx.shrink);
    if (hugs) st.w ??= '.Hug';
    if (ctx.dir === 'row' && st._mlAuto) out.push(`kit.grow(mut v, ${this.key(ctx)})`);
    const after = () => { if (ctx.dir === 'row' && st._mrAuto) out.push(`kit.grow(mut v, ${this.key(ctx)})`); };
    const flexCol = st._display === 'flex' && st._dir === 'col';
    const stretched = !st.align || st.align === '.Stretch';
    const inner = (inh, dir, extra = {}) => ({ ...ctx, root: false, chain: S.chain, inh, dir, stretch: flexCol && stretched, shrink: flexCol && !stretched, ...extra });
    const hint = () => this.textAttr(el, 'placeholder', ctx, out) ?? this.textAttr(el, 'aria-label', ctx, out) ?? '""';

    if (['input', 'textarea', 'select'].includes(tag)) {
      if (value(attr(el, 'type')) === 'password') out.push(this.gap(el, 'component', 'password field is not masked', 'high'));
      for (const name of ['disabled', 'readonly', 'maxlength']) if (attr(el, name)) out.push(this.gap(attr(el, name), 'event', `${name} is not enforced`, 'high'));
    }
    if (tag === 'table') out.push(this.gap(el, 'component', 'table columns are not aligned', 'low'));
    if (ctx.dir === 'col' && (st._mlAuto || st._mrAuto)) out.push(this.gap(el, 'style', 'auto side margin in a column is ignored', 'low'));
    if (tag === 'input' || tag === 'textarea') {
      const type = value(attr(el, 'type')) ?? 'text';
      if (type === 'checkbox') { this.checkbox(el, ctx, out, '""'); return after(); }
      if (!['text', 'search', 'email', 'password', 'number', 'url', 'tel'].includes(type) || typeof type !== 'string') return this.missing(el, ctx, out, 'component', `input type ${typeof type === 'string' ? type : 'dynamic'} has no kit equivalent`);
      if (!tailwind) { st.border_w ??= '1.0'; st.border ??= 'kit.rgb(0x8f8f9d)'; st.radius ??= '4.0'; st.pl ??= '8.0'; st.pr ??= '8.0'; }
      const bind = el.attributes.find((a) => a.type === 'BindDirective' && a.name === 'value');
      let val = '""', msg = '.Noop';
      if (bind) msg = this.bindText(bind, ctx, out, (v) => (val = v)) ?? '.Noop';
      else {
        const v = attr(el, 'value');
        if (v) this.attempt(out, v, null, () => { const r = expr(asNode(value(v)), this.cx({ env: ctx.env })); val = asText(r); });
        const payload = { name: 't', t: STR };
        msg = this.send(el, 'oninput', ctx, out, payload) ?? this.send(el, 'onchange', ctx, out, payload) ?? '.Noop';
      }
      if (ctx.submit) out.push(this.gap(el, 'event', 'Enter in this field does not submit the form', 'high'));
      const { ref } = this.finish(S, ctx, out, true);
      out.push(`kit.field(mut v, ${this.key(ctx)}, ${hint()}, ${val}, ${ref}, { move t => wrap(${msg}) })`);
      return after();
    }
    if (tag === 'select') { this.select(el, ctx, out); return after(); }
    if (tag === 'img') {
      let src = this.textAttr(el, 'src', ctx, out) ?? '""';
      const { ref } = this.finish(S, ctx, out, false);
      out.push(this.gap(el, 'asset', 'images show their description until pixels are uploaded', 'low'));
      out.push(`kit.image(mut v, ${this.key(ctx)}, ${src}, ${this.textAttr(el, 'alt', ctx, out) ?? '""'}, ${ref})`);
      return after();
    }
    if (tag === 'label') {
      const box = kids.find((n) => n.name === 'input' && value(attr(n, 'type')) === 'checkbox');
      if (box && kids.every((n) => n === box || this.isText(n))) { this.checkbox(box, ctx, out, this.textValue(kids.filter((n) => n !== box), ctx, out)); return after(); }
    }
    if (tag === 'hr') { out.push(`kit.col(mut v, ${this.key(ctx)}, ${literal({ h: '.Px(1.0)', bg: 'kit.rgb(0xd1d5db)', ...st })}) { mut v => () }`); return; }

    const textOnly = kids.every((n) => this.isText(n));
    const click = tag === 'a' ? this.link(el, ctx, out) : this.send(el, 'onclick', ctx, out);
    if (tag === 'button' || tag === 'a' || click) {
      let msg = click;
      const type = value(attr(el, 'type'));
      if (!msg && tag === 'button' && ctx.submit && (type === undefined || type === 'submit')) msg = ctx.submit;
      msg ??= '.Noop';
      if (tag === 'button' && !tailwind) Object.assign(st, { pt: '4.0', pb: '4.0', pl: '8.0', pr: '8.0', radius: '4.0', border_w: '1.0', border: 'kit.rgb(0x8f8f9d)', ...st });
      let send = `wrap(${msg})`;
      const dis = attr(el, 'disabled');
      if (dis) {
        const c = dis.value === true ? 'true' : this.attempt(out, dis, 'false', () => truthy(expr(asNode(value(dis)), this.cx({ env: ctx.env }))));
        send = `if ${c} { wrap(.Noop) } else { ${send} }`;
      }
      const across = st._display === 'flex' ? (st._dir ?? 'row') === 'row' : true;
      const { ref, inh } = this.finish(S, ctx, out, textOnly && tag === 'button');
      if (textOnly && tag === 'button') out.push(`kit.button(mut v, ${this.key(ctx)}, ${this.textValue(kids, ctx, out)}, ${ref}, ${send})`);
      else out.push(`kit.tap(mut v, ${this.key(ctx)}, ${ref}, ${across}, ${send}) { mut v =>`, ...indent(this.body(el.fragment.nodes, inner(inh, across ? 'row' : 'col'))), '}');
      return after();
    }

    const disp = st._display;
    const submit = tag === 'form' ? this.send(el, 'onsubmit', ctx, out) : ctx.submit;
    if (textOnly && disp !== 'flex' && disp !== 'grid') {
      if (!kids.length && !Object.keys(st).some((k) => !k.startsWith('_'))) return;
      if (kids.length) {
        if (ctx.dir === 'col' && (st.text ?? ctx.inh.text ?? '.Start') !== '.Start') st.w ??= '.Fill';
        const { ref } = this.finish(S, ctx, out, true);
        out.push(`kit.text(mut v, ${this.key(ctx)}, ${this.textValue(kids, ctx, out)}, ${ref})`);
        return after();
      }
    }
    if (disp === 'grid') { this.grid(el, ctx, out, S, inner); return after(); }
    const inlineRow = !disp && kids.length > 1 && kids.every((n) => this.isText(n) || (n.type === 'RegularElement' && INLINE.has(n.name)));
    const dir = disp === 'flex' ? st._dir ?? 'row' : inlineRow || tag === 'tr' ? 'row' : 'col';
    if (S.overlays.some((o) => o.diff._dir && o.diff._dir !== dir)) out.push(this.gap(el, 'style', 'responsive change of flex direction is not applied', 'low'));
    const { ref, inh } = this.finish(S, ctx, out, false);
    const fnName = st._scroll ? 'scroll' : dir;
    let body = this.body(el.fragment.nodes, inner(inh, st._scroll ? 'col' : dir, { submit }));
    if (st._scroll && dir === 'row') { out.push(this.gap(el, 'style', 'horizontal scrolling is not available', 'high')); body = [`kit.row(mut v, ${this.key(ctx)}, kit.Style {}) { mut v =>`, ...indent(body), '}']; }
    out.push(`kit.${fnName}(mut v, ${this.key(ctx)}, ${ref}) { mut v =>`, ...indent(body), '}');
    after();
  }
  body(nodes, ctx) { const b = this.nodes(nodes, ctx); return b.some((l) => !l.trim().startsWith('//')) ? b : [...b, '()']; }

  textAttr(el, name, ctx, out) {
    const a = attr(el, name);
    if (!a || a.value === true) return null;
    return this.attempt(out, a, null, () => asText(expr(asNode(value(a)), this.cx({ env: ctx.env }))));
  }
  grid(el, ctx, out, S, inner) {
    const cols = S.st._cols ?? 1;
    let colsExpr = `${cols}u64`;
    for (const o of S.overlays) if (o.diff._cols) colsExpr = `if ${o.cond} { ${o.diff._cols}u64 } else { ${colsExpr} }`;
    const { ref, inh } = this.finish(S, ctx, out, false);
    const kids = el.fragment.nodes.filter((n) => !blank(n));
    const ictx = { ...inner(inh, 'col'), stretch: true, shrink: false };
    const c = `c${++this.loopN}`;
    if (kids.length === 1 && kids[0].type === 'EachBlock' && !kids[0].fallback) {
      const pre = [];
      const l = this.loop(kids[0], ictx, pre);
      if (l) {
        const body = this.nodes(kids[0].body.nodes, l.ctx);
        out.push(...pre, `kit.grid(mut v, ${this.key(ctx)}, ${ref}, ${colsExpr}, ${l.src}.len()) { mut v, ${l.ix} =>`, ...indent(body), '}');
        return;
      }
      out.push(...pre);
    }
    if (kids.every((n) => n.type === 'RegularElement' || n.type === 'Component')) {
      const cells = kids.flatMap((k, i) => [`${i ? '} else if' : 'if'} ${c} == ${i}u64 {`, ...indent(this.nodes([k], ictx))]);
      out.push(`kit.grid(mut v, ${this.key(ctx)}, ${ref}, ${colsExpr}, ${kids.length}u64) { mut v, ${c} =>`, ...indent([...cells, ...(cells.length ? ['}'] : ['()'])]), '}');
      return;
    }
    out.push(this.gap(el, 'style', 'grid with mixed blocks is drawn as a column', 'low'));
    out.push(`kit.col(mut v, ${this.key(ctx)}, ${ref}) { mut v =>`, ...indent(this.body(el.fragment.nodes, ictx)), '}');
  }

  /** bind:value on a text field. */
  bindText(bind, ctx, out, setVal) {
    return this.attempt(out, bind, null, () => {
      const r = expr(bind.expression, this.cx({ env: ctx.env }));
      setVal(asText(r));
      if (r.t.k === 'f64') out.push(this.gap(bind, 'event', 'numeric field reformats the text while typing', 'high'));
      else if (r.t.k !== 'str' && !(r.t.k === 'opt' && r.t.e.k === 'str')) throw new Gap('type', 'bind:value on a non-text value');
      return this.setter(bind, ctx, { name: 't', t: STR }, r.t.k === 'f64' ? 'kit.parse(t)' : r.t.k === 'opt' ? '.Some(t.clone())' : null);
    }, 'on');
  }
  /** A message that writes a payload into the bound target. */
  setter(bind, ctx, payload, converted) {
    const loops = this.captures(ctx, [bind.expression]);
    const arm = this.armEnv({ ...ctx, loops });
    const cx = this.cx({ env: new Map([...inOnScope(ctx.env), ...arm.env]), mutable: true });
    let root = bind.expression;
    while (root.object) root = root.object;
    if (!cx.assignable(root.name)) throw new Gap('state', `bind writes to \`${root.name}\`, which is not state here (item of a derived list or a prop)`);
    const lv = expr(bind.expression, cx);
    const name = `E${this.msgs.length}`;
    const fields = [...this.capFields(loops), [payload.name, typeText(payload.t), `move ${payload.name}`]];
    let body = [`${lv.code} = ${converted ?? (isCopy(payload.t) ? payload.name : `${payload.name}.clone()`)}`];
    if (arm.guards.length) body = [`if ${arm.guards.join(' && ')} {`, ...indent(body), '}'];
    const single = !loops.length;
    this.msgs.push({
      decl: single ? `${name}(${typeText(payload.t)})` : `${name} { ${fields.map(([n, t]) => `${n}: ${t}`).join(', ')} }`,
      arm: [`${single ? `.${name}(${payload.name})` : `.${name} { ${fields.map((f) => f[0]).join(', ')} }`} => {`, ...indent(body), '}'],
    });
    return single ? `.${name}(move ${payload.name})` : this.variant(name, fields);
  }
  checkbox(el, ctx, out, label) {
    const S = this.style(el, ctx, out);
    const bind = el.attributes.find((a) => a.type === 'BindDirective' && a.name === 'checked');
    let on = 'false', msg = '.Noop';
    const a = bind ?? attr(el, 'checked');
    if (a) this.attempt(out, a, null, () => (on = truthy(expr(bind ? bind.expression : asNode(value(a)), this.cx({ env: ctx.env })))));
    const payload = { name: 'b', t: BOOL };
    if (bind) msg = this.attempt(out, bind, '.Noop', () => this.setter(bind, ctx, payload), 'on');
    else msg = this.send(el, 'onchange', ctx, out, payload) ?? this.send(el, 'onclick', ctx, out, payload) ?? '.Noop';
    msg = msg.replace('move b', 'b');
    const name = this.textAttr(el, 'aria-label', ctx, out) ?? '""';
    const { ref } = this.finish(S, ctx, out, true);
    out.push(`kit.check(mut v, ${this.key(ctx)}, ${label}, ${name}, ${on}, ${ref}, { b => wrap(${msg}) })`);
  }
  select(el, ctx, out) {
    const options = el.fragment.nodes.filter((n) => !blank(n));
    const fixed = options.every((o) => o.name === 'option' && o.fragment.nodes.every((c) => c.type === 'Text') && (!attr(o, 'value') || typeof value(attr(o, 'value')) === 'string'));
    if (!fixed || !options.length) return this.missing(el, ctx, out, 'component', '<select> with computed options', 'high', 'select');
    const labels = options.map((o) => o.fragment.nodes.map((c) => c.data).join('').trim());
    const values = options.map((o, i) => value(attr(o, 'value')) ?? labels[i]);
    const bind = el.attributes.find((a) => a.type === 'BindDirective' && a.name === 'value');
    let at = '0u64', msg = '.Noop';
    if (bind) this.attempt(out, bind, null, () => {
      const r = expr(bind.expression, this.cx({ env: ctx.env }));
      if (r.t.k !== 'str') throw new Gap('type', 'select bound to a non-string');
      at = values.slice(1).reduce((acc, v, i) => `if ${r.code} == ${str(v)} { ${i + 1}u64 } else { ${acc} }`, '0u64');
      const pick = values.slice(0, -1).reduceRight((acc, v, i) => `if at == ${i}u64 { ${str(v)} } else { ${acc} }`, str(values.at(-1)));
      msg = this.setter(bind, ctx, { name: 'at', t: { k: 'struct', n: '' } }, pick);
      const entry = this.msgs.at(-1);
      entry.decl = entry.decl.replace('app.types.', 'u64');
    }, 'on');
    else out.push(this.gap(el, 'event', '<select> without bind:value is read-only', 'high'));
    msg = msg.replace('move at', 'i').replace(/at: i\b/, 'at: i');
    out.push(`kit.choice(mut v, ${this.key(ctx)}, [${labels.map(str).join(', ')}], ${at}, th.dark, { i => wrap(${msg}) })`);
  }
  link(el, ctx, out) {
    const a = attr(el, 'href');
    const own_ = this.send(el, 'onclick', ctx, out);
    if (own_) return own_;
    if (!a) return '.Noop';
    return this.attempt(out, a, '.Noop', () => {
      const v = value(a);
      if (typeof v === 'string' && !v.startsWith('/')) throw new Gap('route', `external or relative link ${v}`, 'high');
      const r = expr(asNode(v), this.cx({ env: ctx.env }));
      if (r.t.k !== 'str') throw new Gap('route', 'link target is not text');
      this.bubbles.add('OutGo');
      return `.OutGo(${own(r)})`;
    });
  }

  component(el, ctx, out) {
    const imp = this.imports.get(el.name);
    const child = imp?.component ? this.project.compile(imp.component) : null;
    const slot = el.fragment.nodes.filter((n) => !blank(n));
    if (!child) {
      this.missing(el, ctx, out, imp?.external && /icon|lucide|heroicons|phosphor/i.test(imp.external) ? 'asset' : 'component', imp?.component ? `recursive component ${el.name}` : `component ${el.name} is not part of the converted sources`, imp?.external && /icon|lucide/i.test(imp.external) ? 'low' : 'high', el.name);
      if (slot.some((n) => n.type !== 'SnippetBlock')) out.push(...this.nodes(slot, ctx));
      return;
    }
    const stateful = child.stateful;
    for (const n of slot) if (n.type === 'SnippetBlock') out.push(this.gap(n, 'component', `snippet \`${n.expression.name}\` passed to ${el.name} is not rendered`));
    if (slot.length && child.hasChildren && this.inlinable(child)) return this.inline(el, child, slot, ctx, out);
    if (stateful && ctx.loops.length) return this.missing(el, ctx, out, 'state', `${el.name} has its own state and is repeated in {#each}; move that state to the parent`, 'high', el.name);
    const field = stateful ? `child${this.childN++}` : null;
    if (field) this.children.push({ field, ns: child.ns, size: child.size });
    const given = [], callbacks = [];
    for (const a of el.attributes) {
      if (a.type !== 'Attribute') { out.push(this.gap(a, 'component', `${a.type} on a component is not supported`)); continue; }
      const prop = [...child.props.values()].find((p) => p.name === a.name);
      if (!prop) { out.push(this.gap(a, a.name === 'class' || a.name === 'style' ? 'style' : 'component', `\`${a.name}\` is not a prop of ${el.name}`, a.name === 'class' || a.name === 'style' ? 'low' : 'high')); continue; }
      if (prop.callback) { callbacks.push([prop, a]); continue; }
      given.push([prop, a]);
    }
    const props = (env, sink) => given.map(([prop, a]) => sink(a, () => {
      const r = expr(asNode(value(a)), this.cx({ env }), prop.t);
      let v = own(r);
      if (prop.t.k === 'opt' && same(r.t, prop.t.e)) v = `.Some(${v})`;
      else if (!same(prop.t, r.t)) throw new Gap('type', `prop \`${prop.name}\` expects ${typeText(prop.t)}`);
      return `${ident(prop.name)}: ${v}`;
    })).filter(Boolean);
    const viewProps = props(ctx.env, (a, f) => this.attempt(out, a, null, f));
    if (child.usesPath) { this.usesPath = true; viewProps.push('path_: p.path_.clone()'); }
    const key = this.key(ctx);
    const id = ctx.loops.length || field ? null : null;
    void id;

    // Callback props: forwarded in the view when they only send upwards, else handled in `on`.
    const wrapArms = [], onArms = [];
    const caps = [];
    for (const [prop, a] of callbacks) {
      const outName = 'Out' + pascal(prop.name);
      const types = child.outs.get(outName);
      if (!types) { out.push(this.gap(a, 'event', `${el.name} never sends \`${prop.name}\` in the converted code`)); continue; }
      this.attempt(out, a, null, () => {
        const h = this.handler(value(a));
        const names = types.map((_, i) => `a${i}`);
        const env = new Map(ctx.env);
        h.params.forEach((p, i) => env.set(p.name, { code: names[i], t: types[i], place: true }));
        const pat = `.${outName}${names.length ? `(${names.join(', ')})` : ''}`;
        const up = this.upward(h, env);
        if (up) { wrapArms.push(`${pat} => wrap(${up})`); return; }
        const loops = this.captures(ctx, h.body);
        if (loops.length > caps.length) caps.splice(0, caps.length, ...loops);
        onArms.push({ pat, h, env: new Map(h.params.map((p, i) => [p.name, env.get(p.name)])), loops });
      }, 'on');
    }
    for (const b of child.bubbles) { this.bubbles.add(b); wrapArms.push(b === 'OutGo' ? '.OutGo(to) => wrap(.OutGo(to.clone()))' : '.OutDark => wrap(.OutDark)'); }

    const name = `Child${this.msgs.length}`;
    const fields = this.capFields(caps);
    const entry = { decl: fields.length ? `${name} { ${fields.map(([n, t]) => `${n}: ${t}`).join(', ')}, m: app.${child.ns}.Msg }` : `${name}(app.${child.ns}.Msg)` };
    this.msgs.push(entry);
    const arm = this.armEnv({ ...ctx, loops: caps });
    const lines = [];
    for (const o of onArms) {
      const cx = this.cx({ env: new Map([...inOnScope(ctx.env), ...arm.env, ...o.env]), mutable: true });
      let body = this.statements(o.h.body, cx, 'on');
      if (arm.guards.length) body = [`if ${arm.guards.join(' && ')} {`, ...indent(body), '}'];
      lines.push(`${o.pat} => {`, ...indent(body), '}');
    }
    let forward = '_ => {}';
    if (field) {
      const notes = [];
      const inOn = props(new Map(arm.env), (a, f) => { try { return f(); } catch (e) { if (!(e instanceof Gap)) throw e; notes.push(`// prop \`${a.name}\` is not rebuilt for child handlers`); return null; } });
      if (child.usesPath) inOn.push('path_: p.path_.clone()');
      lines.unshift(...notes);
      forward = `other => app.${child.ns}.on(mut s.${field}, app.${child.ns}.Props { ${inOn.join(', ')} }, move other)`;
    }
    const pat = fields.length ? `.${name} { ${[...fields.map((f) => f[0]), 'm'].join(', ')} }` : `.${name}(m)`;
    entry.arm = [`${pat} => {`, '    match move m {', ...indent(indent([...lines, forward])), '    }', '}'];

    const send = (m) => (fields.length ? `.${name} { ${fields.map(([n, , v]) => `${n}: ${v}`).join(', ')}, m: ${m} }` : `.${name}(${m})`);
    const wrap = wrapArms.length ? `{ move m => match move m { ${[...wrapArms, `other => wrap(${send('move other')})`].join(', ')} } }` : `{ move m => wrap(${send('move m')}) }`;
    const args = [field ? `s.${field}` : `app.${child.ns}.State {}`, `app.${child.ns}.Props { ${[`k_: ${key}`, ...viewProps].join(', ')} }`, 'th', 'mut v', wrap];
    let after = [];
    if (child.hasChildren) {
      let body = this.body(slot.filter((n) => n.type !== 'SnippetBlock'), { ...ctx, root: false });
      // Blood refuses two closures that both call `wrap` in one call (aliased_call_arguments).
      if (body.some((l) => /\bwrap\(/.test(l))) {
        out.push(this.gap(el, 'component', `interactive content of ${el.name} is drawn after it, not inside (two closures cannot share \`wrap\`)`));
        after = body;
        body = ['()'];
      }
      out.push(`app.${child.ns}.draw(${args.join(', ')}, { mut v =>`, ...indent(body), '})', ...after);
    } else {
      if (slot.length) out.push(this.gap(el, 'component', `${el.name} does not render the content passed to it`));
      out.push(`app.${child.ns}.draw(${args.join(', ')})`);
    }
  }

  /** A presentational wrapper: its markup can be expanded where it is used. */
  inlinable(c) { return !c.stateful && !c.msgs.length && !c.outs.size && !c.bubbles.size && !c.usesPath && !c.derived.size && !c.consts.size && !c.fns.size; }
  inline(el, child, slot, ctx, out) {
    for (const a of el.attributes) if (a.type !== 'Attribute' || ![...child.props.values()].some((p) => p.name === a.name && !p.callback)) out.push(this.gap(a, a.name === 'class' || a.name === 'style' ? 'style' : 'component', `\`${a.name}\` on ${el.name} is dropped`, a.name === 'class' || a.name === 'style' ? 'low' : 'high'));
    const env = new Map();
    for (const [local, p] of child.props) {
      if (p.callback) continue;
      const a = attr(el, p.name);
      let code = `{ let dflt: ${typeText(p.t)} = ${p.init}; dflt }`;
      if (a) code = this.attempt(out, a, code, () => {
        const r = expr(asNode(value(a)), this.cx({ env: ctx.env }), p.t);
        if (p.t.k === 'opt' && same(r.t, p.t.e)) return `.Some(${own(r)})`;
        if (!same(p.t, r.t)) throw new Gap('type', `prop \`${p.name}\` expects ${typeText(p.t)}`);
        return r.code;
      });
      env.set(local, { code, t: p.t, place: true, view: !/^[sp]\.\w+$/.test(code) });
    }
    const keys = ['info', 'file', 'code', 'ns', 'state', 'props', 'derived', 'consts', 'fns', 'snippets', 'imports', 'childrenName', 'slotted'];
    const saved = Object.fromEntries(keys.map((k) => [k, this[k]]));
    const restore = () => Object.assign(this, saved);
    // `ns` stays the parent's so keys remain unique.
    for (const k of keys) if (k !== 'ns' && k !== 'slotted') this[k] = child[k];
    // Content lays out where it is rendered, with the names of where it was written.
    this.slotted = (at) => {
      const inner = Object.fromEntries(keys.map((k) => [k, this[k]]));
      restore();
      const lines = this.nodes(slot.filter((n) => n.type !== 'SnippetBlock'), { ...at, env: ctx.env, loops: ctx.loops, suffix: ctx.suffix, root: false });
      Object.assign(this, inner);
      return lines;
    };
    try {
      out.push(...this.nodes(child.info.parsed.ast.fragment.nodes, { ...ctx, env, chain: [{ tag: 'body', classes: new Set() }] }));
    } finally { restore(); }
  }

  // ---------- module ----------
  compile() {
    const { ast } = this.info.parsed;
    this.analyse();
    // Snippets are collected up front so renders can precede declarations.
    for (const n of ast.fragment.nodes) if (n.type === 'SnippetBlock') this.snippets.set(n.expression.name, n);
    const view = this.nodes(ast.fragment.nodes, { env: new Map(), loops: [], suffix: '', chain: [{ tag: 'body', classes: new Set() }], inh: { fg: 'th.fg' }, dir: 'col', root: true });
    for (const n of [...this.derived.keys()]) this.derivedType(n);
    this.stateful = this.state.size > 0 || this.children.length > 0;
    const struct = (name, derive, fields) => (fields.length ? `${derive}pub struct ${name} {\n${fields.map((f) => `    ${f}`).join('\n')}\n}` : `${derive}pub struct ${name} {}`);
    const state = [...this.state].map(([n, s]) => `pub ${ident(n)}: ${typeText(s.t)} = ${s.init}`).concat(this.children.map((c) => `pub ${c.field}: app.${c.ns}.State = app.${c.ns}.State {}`));
    const props = [...this.props.values()].filter((p) => !p.callback).map((p) => `pub ${ident(p.name)}: ${typeText(p.t)} = ${p.init}`);
    props.push('pub k_: str = ""');
    if (this.usesPath) props.push('pub path_: str = ""');
    const variants = ['Noop', ...[...this.outs].map(([n, t]) => (t.length ? `${n}(${t.map(typeText).join(', ')})` : n)), ...(this.bubbles.has('OutGo') ? ['OutGo(str)'] : []), ...(this.bubbles.has('OutDark') ? ['OutDark'] : []), ...this.msgs.map((m) => m.decl)];
    const arms = this.msgs.flatMap((m) => m.arm ?? []);
    const childrenParam = this.hasChildren ? ', children: |mut kit.View<M>| -> ()' : '';
    const header = `// Converted from ${this.file}\nnamespace app.${this.ns}\n`;
    return [
      header + (this.top.length ? this.top.join('\n') + '\n' : ''),
      struct('State', '@derive(Eq, std.Json) ', state),
      struct('Props', '', props),
      `@derive(Eq) pub enum Msg { ${variants.join(', ')} }`,
      `pub fn on(mut s: State, p: Props, move msg: Msg) {\n    match move msg {\n${indent(indent([...arms, '_ => {}'])).join('\n')}\n    }\n}`,
      ...this.helpers,
      `pub fn draw<M: std.Clone + std.Storable>(s: State, p: Props, th: app.theme.Theme, mut v: kit.View<M>, wrap: |move Msg| -> M${childrenParam}) {\n${indent(view.length ? view : ['()']).join('\n')}\n}`,
    ].join('\n\n') + '\n';
  }
}
