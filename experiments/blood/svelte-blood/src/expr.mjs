// Typed JS -> Blood. Every result is {code, t, place}; anything unsupported throws Gap.
import { Gap, F64, STR, BOOL, UNKNOWN, vec, opt, isCopy, same, ident, local, str, float, defaultOf, typeText } from './types.mjs';
import { unwrap } from './parse.mjs';

const R = (code, t, place = false) => ({ code, t, place });
export const own = (r) => (r.place && !isCopy(r.t) ? `${r.code}.clone()` : r.code);
const paren = (c) => (/^[\w."]+(\(.*\))?$/.test(c) ? c : `(${c})`);

export function truthy(r) {
  switch (r.t.k) {
    case 'bool': return r.code;
    case 'str': return `${paren(r.code)}.len() > 0`;
    case 'f64': return `(${r.code} != 0.0 && !${paren(r.code)}.is_nan())`;
    case 'opt':
      if (r.t.e.k === 'struct' || r.t.e.k === 'vec') return `!(${r.code} is .None)`;
      return truthy(R(`(${own(r)} ?? ${defaultOf(r.t.e)})`, r.t.e));
    case 'vec': case 'struct': return 'true';
    default: throw new Gap('expr', 'truthiness of a value with unknown type');
  }
}
export function asText(r) {
  if (r.t.k === 'str') return r.code;
  if (r.t.k === 'f64') return `kit.num(${r.code})`;
  if (r.t.k === 'bool') return `if ${r.code} { "true" } else { "false" }`;
  if (r.t.k === 'opt') return r.t.e.k === 'str' ? `${own(r)} ?? ""` : (() => { throw new Gap('expr', 'text of a nullable non-string'); })();
  throw new Gap('expr', `cannot print a ${r.t.k} value as text`);
}

/** cx: {lookup(name), types, callFn(name, args, cx), special(node, cx)} */
export function expr(node, cx, want) {
  node = unwrap(node);
  const sp = cx.special?.(node, cx);
  if (sp) return sp;
  switch (node.type) {
    case 'Literal': {
      const v = node.value;
      if (typeof v === 'string') return R(str(v), STR);
      if (typeof v === 'number') return R(float(v), F64);
      if (typeof v === 'boolean') return R(String(v), BOOL);
      if (v === null && want?.k === 'opt') return R('Option.None', want);
      throw new Gap('expr', `literal ${node.raw}`);
    }
    case 'Identifier': {
      if (node.name === 'undefined' && want?.k === 'opt') return R('Option.None', want);
      const e = cx.lookup(node.name);
      if (!e) throw new Gap('expr', `\`${node.name}\` is not defined in converted code (import, store or unsupported declaration)`);
      return R(e.code, e.t, e.place);
    }
    case 'TemplateLiteral': {
      let out = '"';
      node.quasis.forEach((q, i) => {
        out += str(q.value.cooked).slice(1, -1);
        if (i < node.expressions.length) out += '${' + asText(expr(node.expressions[i], cx)) + '}';
      });
      return R(out + '"', STR);
    }
    case 'UnaryExpression': {
      if (node.operator === '-' && typeof node.argument.value === 'number') return R(`-${float(node.argument.value)}`, F64);
      const a = expr(node.argument, cx);
      if (node.operator === '!') return R(`!(${truthy(a)})`, BOOL);
      if (node.operator === '-' && a.t.k === 'f64') return R(`(0.0 - ${a.code})`, F64);
      throw new Gap('expr', `operator ${node.operator}`);
    }
    case 'BinaryExpression': return binary(node, cx);
    case 'LogicalExpression': {
      const a = expr(node.left, cx, want);
      if (node.operator === '??') {
        if (a.t.k !== 'opt') return a;
        const b = expr(node.right, cx, a.t.e);
        if (!same(b.t, a.t.e)) throw new Gap('type', '?? between values of different types');
        return R(`(${own(a)} ?? ${own(b)})`, a.t.e);
      }
      const b = expr(node.right, cx, a.t);
      if (a.t.k === 'bool' && b.t.k === 'bool') return R(`(${a.code} ${node.operator} ${b.code})`, BOOL);
      if (same(a.t, b.t) && (a.t.k === 'str' || a.t.k === 'f64')) {
        const [x, y] = node.operator === '||' ? [own(a), own(b)] : [own(b), own(a)];
        return R(`(if ${truthy(a)} { ${x} } else { ${y} })`, a.t);
      }
      return R(`(${truthy(a)} ${node.operator} ${truthy(b)})`, BOOL);
    }
    case 'ConditionalExpression': {
      const c = truthy(expr(node.test, cx));
      let a, b;
      const nul = (n) => (n.type === 'Literal' && n.value === null) || n.name === 'undefined';
      if (nul(node.consequent)) {
        b = expr(node.alternate, cx);
        const t = b.t.k === 'opt' ? b.t : opt(b.t);
        return R(`{ let pick: ${typeText(t)} = if ${c} { .None } else { ${b.t.k === 'opt' ? own(b) : `.Some(${own(b)})`} }; pick }`, t);
      }
      { a = expr(node.consequent, cx, want); b = expr(node.alternate, cx, a.t); }
      if (!same(a.t, b.t)) throw new Gap('expr', 'conditional branches have different types');
      return R(`(if ${c} { ${own(a)} } else { ${own(b)} })`, a.t);
    }
    case 'MemberExpression': return member(node, cx);
    case 'CallExpression': return call(node, cx, want);
    case 'ArrayExpression': {
      let et = want?.k === 'vec' ? want.e : undefined;
      let plain = [], parts = [];
      for (const el of node.elements) {
        if (el?.type === 'SpreadElement') {
          const a = expr(el.argument, cx, want);
          if (a.t.k !== 'vec' || (et && !same(a.t.e, et))) throw new Gap('expr', 'spread of a non-array');
          et ??= a.t.e;
          if (plain.length) parts.push(`[${plain.join(', ')}]`);
          plain = [];
          parts.push(own(a));
        } else {
          const v = expr(el, cx, et);
          et ??= v.t;
          if (!same(v.t, et)) throw new Gap('type', 'array with mixed element types');
          plain.push(own(v));
        }
      }
      if (plain.length || !parts.length) parts.push(`[${plain.join(', ')}]`);
      if (!et) throw new Gap('type', 'empty array with no known element type');
      return R(parts.reduce((a, b) => `kit.concat(${a}, ${b})`), vec(et));
    }
    case 'ObjectExpression': return object(node, cx, want);
    case 'AwaitExpression': throw new Gap('async', '`await` is not supported');
    default: throw new Gap('expr', `${node.type} is not supported`);
  }
}

function binary(node, cx) {
  const op = { '===': '==', '!==': '!=' }[node.operator] ?? node.operator;
  const nul = (n) => (n.type === 'Literal' && n.value === null) || n.name === 'undefined';
  if (op === '==' || op === '!=') {
    const side = nul(node.right) ? node.left : nul(node.left) ? node.right : null;
    if (side) {
      const a = expr(side, cx);
      if (a.t.k !== 'opt') throw new Gap('expr', 'null comparison on a non-nullable value');
      return R(op === '==' ? `(${a.code} is .None)` : `!(${a.code} is .None)`, BOOL);
    }
  }
  const a = expr(node.left, cx), b = expr(node.right, cx, a.t);
  if (op === '+' && (a.t.k === 'str' || b.t.k === 'str')) return R('"${' + asText(a) + '}${' + asText(b) + '}"', STR);
  if ((op === '==' || op === '!=') && a.t.k === 'opt' && b.t.k !== 'opt') return R(`(${a.code} ${op} .Some(${own(b)}))`, BOOL);
  if (!same(a.t, b.t)) throw new Gap('expr', `\`${node.operator}\` between ${a.t.k} and ${b.t.k}`);
  if (op === '==' || op === '!=') return R(`(${a.code} ${op} ${b.code})`, BOOL);
  if (['<', '<=', '>', '>='].includes(op) && (a.t.k === 'f64' || a.t.k === 'str')) return R(`(${a.code} ${op} ${b.code})`, BOOL);
  if (['+', '-', '*', '/', '%'].includes(op) && a.t.k === 'f64') return R(`(${a.code} ${op} ${b.code})`, F64);
  throw new Gap('expr', `operator ${node.operator} on ${a.t.k}`);
}

function member(node, cx) {
  const e = !node.computed && node.object.type === 'Identifier' && !cx.locals.has(node.object.name) && cx.types.enums.get(cx.types.scope?.get('#' + node.object.name));
  if (e && e.has(node.property.name)) {
    const v = e.get(node.property.name);
    return typeof v === 'string' ? R(str(v), STR) : R(float(v), F64);
  }
  const o = expr(node.object, cx);
  if (node.computed) {
    const i = expr(node.property, cx);
    if (o.t.k !== 'vec' || i.t.k !== 'f64') throw new Gap('expr', 'computed property access');
    // An out-of-range read is `undefined` in JS and a trap in Blood.
    return R(`(if kit.index(${i.code}) < ${o.code}.len() { ${o.code}[kit.index(${i.code})].clone() } else { ${defaultOf(o.t.e)} })`, o.t.e);
  }
  const name = node.property.name;
  if (name === 'length' && o.t.k === 'vec') return R(`${o.code}.len().to_f64()`, F64);
  if (name === 'length' && o.t.k === 'str') return R(`std.text.char_count(${o.code}).to_f64()`, F64);
  if (o.t.k === 'struct') {
    const t = cx.types.structs.get(o.t.n)?.get(ident(name));
    if (t) return R(`${o.code}.${ident(name)}`, t, true);
  }
  if (o.t.k === 'opt' && o.t.e.k === 'struct' && node.optional) {
    const t = cx.types.structs.get(o.t.e.n)?.get(ident(name));
    const read = `(${own(o)} ?? ${defaultOf(o.t.e)}).${ident(name)}`;
    if (t) {
      const out = t.k === 'opt' ? t : opt(t);
      // The annotation gives `.Some`/`.None` their type wherever the expression lands.
      return R(`{ let chain: ${typeText(out)} = if !(${o.code} is .None) { ${t.k === 'opt' ? read : `.Some(${read})`} } else { .None }; chain }`, out);
    }
  }
  if (o.t.k === 'opt') throw new Gap('expr', `property \`${name}\` of a nullable value`);
  throw new Gap('expr', `property \`${name}\` on ${o.t.k}`);
}

/** An arrow callback as a Blood closure over one element. */
function closure(fn, et, cx, want) {
  if (fn?.type !== 'ArrowFunctionExpression' || fn.params.length !== 1 || fn.params[0].type !== 'Identifier') throw new Gap('expr', 'array callback must be a one-parameter arrow function');
  let body = fn.body;
  if (body.type === 'BlockStatement') {
    if (body.body.length !== 1 || body.body[0].type !== 'ReturnStatement') throw new Gap('expr', 'array callback with several statements');
    body = body.body[0].argument;
  }
  const name = local(fn.params[0].name);
  const inner = { ...cx, lookup: (n) => (n === fn.params[0].name ? { code: name, t: et, place: true } : cx.lookup(n)) };
  return { name, r: expr(body, inner, want) };
}

function object(node, cx, want) {
  if (want?.k === 'opt') want = want.e;
  const spread = node.properties.filter((p) => p.type === 'SpreadElement');
  let base;
  if (spread.length) {
    if (spread.length > 1 || node.properties[0] !== spread[0]) throw new Gap('expr', 'object spread must come first');
    base = expr(spread[0].argument, cx);
    want = base.t;
  }
  if (want?.k !== 'struct') {
    const keys = node.properties.map((p) => ident(p.key?.name ?? p.key?.value));
    const hit = [...cx.types.structs].find(([, f]) => keys.every((k) => f.has(k)) && keys.length === f.size);
    if (!hit) throw new Gap('type', 'object literal with no matching declared type');
    want = { k: 'struct', n: hit[0] };
  }
  const fields = cx.types.structs.get(want.n);
  const out = [];
  for (const p of node.properties) {
    if (p.type === 'SpreadElement') continue;
    const k = ident(p.key.name ?? p.key.value), t = fields.get(k);
    if (!t || p.computed) throw new Gap('type', `field \`${k}\` is not part of ${want.n}`);
    let v = expr(p.value, cx, t);
    out.push(`${k}: ${t.k === 'opt' && v.t.k !== 'opt' ? `.Some(${own(v)})` : own(v)}`);
    if (!same(v.t, t) && !(t.k === 'opt' && same(v.t, t.e))) throw new Gap('type', `field \`${k}\` expects ${typeText(t)}`);
  }
  if (base) out.push(`..${base.code}.clone()`);
  return R(`app.types.${want.n} { ${out.join(', ')} }`, want);
}

function call(node, cx, want) {
  const c = unwrap(node.callee), args = node.arguments;
  if (c.type === 'Identifier') {
    if (c.name === 'fetch') throw new Gap('async', '`fetch` needs an async Blood implementation');
    if (c.name === 'String') return R(asText(expr(args[0], cx)), STR);
    if (c.name === 'Number') { const a = expr(args[0], cx); if (a.t.k === 'f64') return a; if (a.t.k === 'str') return R(`kit.parse(${a.code})`, F64); }
    const r = cx.callFn?.(c.name, args, cx);
    if (r) return r;
    throw new Gap('expr', `call to \`${c.name}\` which was not converted`);
  }
  if (c.type !== 'MemberExpression' || c.computed) throw new Gap('expr', 'unsupported call');
  const m = c.property.name;
  if (c.object.name === 'Math' && !cx.lookup('Math')) {
    const a = args.map((x) => { const v = expr(x, cx); if (v.t.k !== 'f64') throw new Gap('expr', `Math.${m} of a non-number`); return paren(v.code); });
    if (['floor', 'ceil', 'abs', 'sqrt'].includes(m)) return R(`${a[0]}.${m}()`, F64);
    if (m === 'round') return R(`(${a[0]} + 0.5).floor()`, F64);
    if ((m === 'max' || m === 'min') && a.length === 2) return R(`std.f64.${m}(${a[0]}, ${a[1]})`, F64);
    throw new Gap('expr', `Math.${m}`);
  }
  const o = expr(c.object, cx);
  const arg = (i, t) => { const v = expr(args[i], cx, t); if (t && !same(v.t, t)) throw new Gap('expr', `.${m}() argument type`); return v; };
  if (o.t.k === 'str') {
    const s = o.code;
    if (m === 'toUpperCase' || m === 'toLowerCase') return R(`std.text.${m === 'toUpperCase' ? 'upper' : 'lower'}(${s})`, STR);
    if (m === 'trim') return R(`std.text.trim(${s})`, STR);
    if (m === 'includes' && args.length === 1) return R(`std.text.contains(${s}, ${arg(0, STR).code})`, BOOL);
    if (m === 'startsWith' && args.length === 1) return R(`std.text.starts_with(${s}, ${arg(0, STR).code})`, BOOL);
    if (m === 'endsWith' && args.length === 1) return R(`std.text.ends_with(${s}, ${arg(0, STR).code})`, BOOL);
    if (m === 'split' && args.length === 1 && args[0].value !== '') return R(`std.text.split(${s}, ${arg(0, STR).code})`, vec(STR));
    if (m === 'replaceAll') return R(`std.text.replace(${s}, ${arg(0, STR).code}, ${arg(1, STR).code})`, STR);
  }
  if (o.t.k === 'f64' && m === 'toString' && !args.length) return R(`kit.num(${o.code})`, STR);
  if (o.t.k === 'vec') {
    const et = o.t.e;
    // A literal would be a fixed array, which has none of these methods.
    const list = o.code.startsWith('[') ? `{ let list: Vec<${typeText(et)}> = ${o.code}; list }` : paren(o.code);
    if (['filter', 'some', 'every', 'find', 'map'].includes(m)) {
      const { name, r } = closure(args[0], et, cx, m === 'map' ? (want?.e ?? et) : undefined);
      const fn = `{ ${name} => ${m === 'map' ? own(r) : truthy(r)} }`;
      if (m === 'filter') return R(`${list}.filter(${fn})`, o.t);
      if (m === 'some') return R(`${list}.any(${fn})`, BOOL);
      if (m === 'every') return R(`${list}.all(${fn})`, BOOL);
      if (m === 'find') return R(`${list}.find(${fn})`, opt(et));
      return R(`${list}.map(${fn})`, vec(r.t));
    }
    if (m === 'includes' && args.length === 1) return R(`${list}.contains(${arg(0, et).code})`, BOOL);
    if (m === 'join' && et.k === 'str') return R(`std.text.join(${own(o)}, ${args.length ? arg(0, STR).code : '","'})`, STR);
    if (m === 'slice') return R(`kit.slice(${own(o)}, ${args[0] ? arg(0, F64).code : '0.0'}, ${args[1] ? arg(1, F64).code : `${o.code}.len().to_f64()`})`, o.t);
    if (m === 'concat' && args.length === 1) return R(`kit.concat(${own(o)}, ${own(arg(0, o.t))})`, o.t);
    if (m === 'toReversed') return R(`kit.reversed(${own(o)})`, o.t);
  }
  throw new Gap('expr', `method \`.${m}()\` on ${o.t.k === 'unknown' ? 'a value of unknown type' : o.t.k}`);
}

/** Statement -> Blood lines. `cx.assignable(name)` tells whether a name is mutable state. */
export function stmt(node, cx) {
  switch (node.type) {
    case 'BlockStatement': return block(node.body, cx);
    case 'EmptyStatement': return [];
    case 'ExpressionStatement': return effect(unwrap(node.expression), cx);
    case 'VariableDeclaration': {
      const out = [];
      for (const d of node.declarations) {
        if (d.id.type !== 'Identifier' || !d.init) throw new Gap('expr', 'destructuring or uninitialised local');
        const v = expr(d.init, cx, d.id.typeAnnotation ? cx.types.fromTs(d.id.typeAnnotation) : undefined);
        const n = local(d.id.name);
        out.push(`let ${n}: ${typeText(v.t)} = ${own(v)}`);
        const init = unwrap(d.init).type;
        cx.locals.set(d.id.name, { code: n, t: v.t, place: true, fresh: ['Literal', 'ArrayExpression', 'ObjectExpression', 'TemplateLiteral', 'BinaryExpression'].includes(init) });
      }
      return out;
    }
    case 'IfStatement': {
      const c = truthy(expr(node.test, cx));
      const out = [`if (${c}) {`, ...indent(stmt(node.consequent, cx))];
      if (node.alternate) out.push('} else {', ...indent(stmt(node.alternate, cx)));
      return [...out, '}'];
    }
    case 'ReturnStatement': {
      if (!node.argument) return ['return'];
      if (!cx.returns) throw new Gap('expr', 'handler returns a value');
      const v = expr(node.argument, cx, cx.returns.t);
      if (v.t.k === 'unknown') throw new Gap('type', 'returns a value of unknown type');
      const t = (cx.returns.t ??= v.t);
      if (t.k === 'opt' && same(v.t, t.e)) return [`return .Some(${own(v)})`];
      if (!same(v.t, t)) throw new Gap('type', 'returns values of different types');
      return [`return ${own(v)}`];
    }
    case 'ForOfStatement': {
      const d = node.left.declarations?.[0];
      const src = expr(node.right, cx);
      if (node.await || d?.id.type !== 'Identifier' || src.t.k !== 'vec') throw new Gap('expr', 'unsupported for-of loop');
      const n = local(d.id.name);
      cx.locals.set(d.id.name, { code: n, t: src.t.e, place: true });
      return [`for ${n} in ${own(src)} {`, ...indent(stmt(node.body, cx)), '}'];
    }
    case 'TryStatement': throw new Gap('async', 'try/catch is not supported');
    default: throw new Gap('expr', `${node.type} is not supported`);
  }
}
export const indent = (lines) => lines.map((l) => '    ' + l);
export const block = (nodes, cx) => nodes.flatMap((n) => stmt(n, cx));

let tmp = 0;
function target(node, cx, inPlace = false) {
  node = unwrap(node);
  const root = (n) => (n.type === 'MemberExpression' ? root(n.object) : n);
  const r = root(node);
  const local = r.type === 'Identifier' && cx.locals.get(r.name);
  // A local holding an object or array is a reference in JS but a copy here.
  if (local && !local.fresh && (inPlace || node.type === 'MemberExpression')) throw new Gap('state', `changes \`${r.name}\` in place; in Blood it is a copy of the original`);
  if (r.type !== 'Identifier' || !cx.assignable(r.name)) throw new Gap('state', `writes to \`${r.name ?? 'an expression'}\`, which is not state reachable from this handler`);
  if (node.type === 'MemberExpression' && node.computed) {
    const o = expr(node.object, cx), i = expr(node.property, cx);
    return { code: `${o.code}[kit.index(${i.code})]`, t: o.t.e, guard: `kit.index(${i.code}) < ${o.code}.len()` };
  }
  return expr(node, cx);
}

function effect(node, cx) {
  const guarded = (t, lines) => (t.guard ? [`if ${t.guard} {`, ...indent(lines), '}'] : lines);
  if (node.type === 'AssignmentExpression') {
    const l = target(node.left, cx);
    const op = node.operator;
    const v = expr(node.right, cx, l.t.k === 'opt' ? l.t.e : l.t);
    if (l.t.k === 'opt') {
      if (op !== '=') throw new Gap('expr', `${op} on a nullable`);
      const nul = node.right.value === null || node.right.name === 'undefined';
      if (!nul && !same(v.t, l.t) && !same(v.t, l.t.e)) throw new Gap('type', 'assigns another type to a nullable');
      return guarded(l, [`${l.code} = ${nul ? '.None' : v.t.k === 'opt' ? own(v) : `.Some(${own(v)})`}`]);
    }
    if (op === '+=' && l.t.k === 'str') { const n = `tmp${++tmp}`; return guarded(l, [`let ${n} = ${asText(v)}`, `${l.code}.push(${n})`]); }
    if (!same(v.t, l.t)) throw new Gap('type', `assigns ${v.t.k} to ${l.t.k}`);
    if (op !== '=' && !(['+=', '-=', '*=', '/='].includes(op) && l.t.k === 'f64')) throw new Gap('expr', `operator ${op}`);
    const n = `tmp${++tmp}`;
    return guarded(l, [`let ${n} = ${own(v)}`, `${l.code} ${op} ${isCopy(v.t) ? n : `move ${n}`}`]);
  }
  if (node.type === 'UpdateExpression') {
    const l = target(node.argument, cx);
    if (l.t.k !== 'f64') throw new Gap('expr', '++/-- on a non-number');
    return guarded(l, [`${l.code} ${node.operator === '++' ? '+=' : '-='} 1.0`]);
  }
  if (node.type === 'CallExpression') {
    const c = unwrap(node.callee);
    if (c.type === 'MemberExpression') {
      const m = c.property.name;
      if ((m === 'preventDefault' || m === 'stopPropagation') && cx.isEvent?.(c.object.name)) return [];
      if (c.object.name === 'console') return [cx.note(node, 'console output is dropped')];
      if (m === 'push' || m === 'unshift') {
        const l = target(c.object, cx, true);
        if (l.t.k === 'vec' && node.arguments.length === 1) {
          const v = expr(node.arguments[0], cx, l.t.e), n = `tmp${++tmp}`;
          if (!same(v.t, l.t.e)) throw new Gap('type', `pushes ${v.t.k} into a list of ${l.t.e.k}`);
          if (m === 'unshift') return [`let ${n} = kit.concat([${own(v)}], ${l.code}.clone())`, `${l.code} = move ${n}`];
          return [`let ${n} = ${own(v)}`, `${l.code}.push(${isCopy(v.t) ? n : `move ${n}`})`];
        }
      }
      if (m === 'splice' && node.arguments.length === 2 && node.arguments[1].value === 1) {
        const l = target(c.object, cx, true), i = expr(node.arguments[0], cx);
        if (l.t.k === 'vec' && i.t.k === 'f64') {
          const n = `tmp${++tmp}`;
          return [`let ${n} = ${i.code}`, `if ${n} >= 0.0 {`, `    let ${n}r = kit.concat(kit.slice(${l.code}.clone(), 0.0, ${n}), kit.slice(${l.code}.clone(), ${n} + 1.0, ${l.code}.len().to_f64()))`, `    ${l.code} = move ${n}r`, '}'];
        }
      }
    }
    if (c.type === 'Identifier') {
      const lines = cx.runFn?.(c.name, node.arguments, cx);
      if (lines) return lines;
      if (c.name === 'fetch') throw new Gap('async', '`fetch` needs an async Blood implementation');
      throw new Gap('expr', `call to \`${c.name}\` which was not converted`);
    }
    if (c.type === 'MemberExpression' && c.object.name && !cx.lookup(c.object.name)) throw new Gap('expr', `\`${c.object.name}.${c.property.name}()\` is a browser or imported API`);
    throw new Gap('expr', `\`.${c.property?.name}()\` as a statement`);
  }
  if (node.type === 'LogicalExpression' && node.operator === '&&') return [`if (${truthy(expr(node.left, cx))}) {`, ...indent(effect(unwrap(node.right), cx)), '}'];
  throw new Gap(node.type === 'AwaitExpression' ? 'async' : 'expr', `${node.type} as a statement`);
}
