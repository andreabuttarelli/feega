import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseSvelte, parseTs } from './parse.mjs';
import { Types, snake, str, Gap } from './types.mjs';
import { Theme, cssRules } from './style.mjs';
import { Component } from './emit.mjs';
import { handoff, AGENTS } from './handoff.mjs';

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const RESERVED = new Set(['main', 'theme', 'types', 'base', 'view', 'package']);

function files(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    e.isDirectory() ? files(p, out) : out.push(p);
  }
  return out;
}

class Project {
  constructor(input) {
    this.input = path.resolve(input);
    const single = fs.statSync(this.input).isFile();
    this.sveltekit = !single && fs.existsSync(path.join(this.input, 'src/routes'));
    this.root = single ? path.dirname(this.input) : this.input;
    this.lib = path.join(this.root, 'src/lib');
    this.types = new Types(); this.theme = new Theme(); this.gaps = []; this.byKey = new Map(); this.infos = new Map(); this.done = new Map(); this.busy = new Set(); this.names = new Set(RESERVED);
    this.globalSheets = []; this.tailwind = false; this.modules = new Map();
    const all = single ? [this.input] : files(this.sveltekit ? path.join(this.root, 'src') : this.root);
    this.entries = all.filter((f) => f.endsWith('.svelte') && (!this.sveltekit || /\/\+(page|layout)\.svelte$/.test(f)));
    for (const css of all.filter((f) => f.endsWith('.css'))) this.addCss(css);
    this.tailwind ||= !single && fs.existsSync(path.join(this.root, 'package.json')) && fs.readFileSync(path.join(this.root, 'package.json'), 'utf8').includes('tailwindcss');
  }
  gap(g) {
    const key = `${g.file}:${g.line}:${g.kind}:${g.note}`;
    if (!this.byKey.has(key)) {
      const id = `SB-${String(this.gaps.length + 1).padStart(3, '0')}`;
      this.byKey.set(key, id);
      this.gaps.push({ id, ...g });
    }
    return this.byKey.get(key);
  }
  addCss(file) {
    const code = fs.readFileSync(file, 'utf8');
    if (/@tailwind|@import\s+["']tailwindcss/.test(code)) this.tailwind = true;
    try {
      const parsed = parseSvelte_css(code);
      this.globalSheets.push(...this.rules(parsed.sheet, parsed.code, path.relative(this.root, file)));
    } catch { this.gap({ kind: 'style', severity: 'low', file: path.relative(this.root, file), line: 1, source: '', note: 'stylesheet could not be parsed', blood: 'src/theme.blood:theme' }); }
  }
  rules(sheet, code, rel) {
    return cssRules(sheet, code, this.theme, (at, what) => this.gap({ kind: 'style', severity: 'low', file: rel, line: code.slice(0, at).split('\n').length, source: what, note: `${what} is ignored`, blood: 'src/theme.blood:theme' }));
  }
  /** A file's own types plus the ones it imports or re-exports. */
  module(file, body) {
    let m = this.modules.get(file);
    if (m) return m;
    m = { file, scope: new Map(), decls: new Map(), imports: new Map() };
    this.modules.set(file, m);
    body ??= parseTs(file);
    m.code = fs.readFileSync(file, 'utf8');
    for (let n of body) {
      if (n.type === 'ExportNamedDeclaration' && n.declaration) n = n.declaration;
      // Enums go first so that aliases such as `(typeof X)[keyof typeof X]` find them.
      if (n.type === 'TSEnumDeclaration') this.types.declareEnum(m.scope, n.id.name, n);
      else if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (d.id.type === 'Identifier' && d.init) this.types.declareEnum(m.scope, d.id.name, d.init);
      if (n.type === 'TSInterfaceDeclaration' || n.type === 'TSTypeAliasDeclaration') this.types.declare(m.scope, n.id.name, n);
      else if (n.type === 'FunctionDeclaration') m.decls.set(n.id.name, { node: n });
      else if (n.type === 'VariableDeclaration' && n.kind === 'const') for (const d of n.declarations) if (d.id.type === 'Identifier' && d.init) m.decls.set(d.id.name, { node: d.init, ann: d.id.typeAnnotation, decl: n, constant: !/Function/.test(d.init.type) });
    }
    for (const n of body) {
      if (!['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(n.type) || !n.source) continue;
      const target = this.resolveImport(file, n.source.value);
      if (!target?.endsWith('.ts')) continue;
      const dep = this.module(target);
      if (n.type === 'ExportAllDeclaration') for (const [k, v] of dep.scope) m.scope.set(k, v);
      else for (const s of n.specifiers) {
        const from = s.imported?.name ?? s.local?.name;
        const as = n.type === 'ImportDeclaration' ? s.local.name : s.exported.name;
        for (const mark of ['', '#']) if (dep.scope.has(mark + from)) m.scope.set(mark + as, dep.scope.get(mark + from));
        m.imports.set(as, { module: dep, name: from });
      }
    }
    return m;
  }
  /** The function or constant `name` of a module, following re-exports. */
  find(module, name, seen = new Set()) {
    if (!module || seen.has(module)) return null;
    seen.add(module);
    if (module.decls.has(name)) return { module, ...module.decls.get(name) };
    const next = module.imports.get(name);
    return next ? this.find(next.module, next.name, seen) : null;
  }
  resolveImport(from, spec) {
    let base;
    if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec);
    else if (spec === '$lib' || spec.startsWith('$lib/')) base = path.join(this.lib, spec.slice(5));
    else return null;
    for (const p of [base, base + '.svelte', base + '.ts', path.join(base, 'index.ts'), base.replace(/\.js$/, '.ts')]) if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
    return null;
  }
  /** `export { default as X } from './X.svelte'` in an index.ts. */
  barrel(file, name) {
    for (const n of parseTs(file)) {
      if (n.type !== 'ExportNamedDeclaration' || !n.source) continue;
      const s = n.specifiers.find((x) => x.exported.name === name);
      if (s) return this.resolveImport(file, n.source.value);
    }
    return null;
  }
  load(file) {
    let info = this.infos.get(file);
    if (info) return info;
    const rel = path.relative(this.root, file);
    let parsed;
    try { parsed = parseSvelte(file); } catch (e) {
      this.gap({ kind: 'component', severity: 'high', file: rel, line: 1, source: '', note: `could not parse: ${e.message.split('\n')[0]}`, blood: 'src' });
      parsed = { code: '', ast: { fragment: { nodes: [] } }, script: [], module: [] };
    }
    const imports = new Map();
    for (const n of [...parsed.module, ...parsed.script]) {
      if (n.type !== 'ImportDeclaration') continue;
      for (const s of n.specifiers) {
        let target = this.resolveImport(file, n.source.value);
        if (target && !target.endsWith('.svelte') && s.imported) target = this.barrel(target, s.imported.name) ?? target;
        imports.set(s.local.name, target?.endsWith('.svelte') ? { component: target } : { external: n.source.value });
      }
    }
    let module = { scope: new Map(), imports: new Map(), decls: new Map() };
    if (parsed.code) module = this.module(file, [...parsed.module, ...parsed.script]);
    info = { file, rel, parsed, imports, module, ns: this.nameFor(file) };
    this.infos.set(file, info);
    return info;
  }
  nameFor(file) {
    let base = path.basename(file, '.svelte');
    if (this.sveltekit && base.startsWith('+')) {
      const route = path.relative(path.join(this.root, 'src/routes'), path.dirname(file));
      base = base.slice(1) + (route ? '_' + route : '');
    }
    let name = snake(base).replace(/^_+|_+$/g, '') || 'component';
    for (let i = 2, n = name; this.names.has(name); i++) name = `${n}_${i}`;
    this.names.add(name);
    return name;
  }
  rulesFor(c) {
    c.info.rules ??= [...this.globalSheets, ...this.rules(c.info.parsed.ast.css?.children, c.info.parsed.code, c.file)];
    return c.info.rules;
  }
  compile(file) {
    if (this.done.has(file)) return this.done.get(file);
    if (this.busy.has(file)) return null;
    this.busy.add(file);
    const info = this.load(file);
    const scope = this.types.scope;
    this.types.scope = info.module.scope;
    let c = new Component(this, info);
    try { c.output = c.compile(); } catch (e) {
      if (process.env.SB_DEBUG) console.error(e);
      // A converter failure costs one component, never the project.
      const id = this.gap({ kind: 'component', severity: 'high', file: info.rel, line: 1, source: info.parsed.code.slice(0, 600), note: `converter failed on this component: ${e.message}`, blood: `src/${info.ns}.blood:draw` });
      c = new Component(this, { ...info, parsed: { code: '', ast: { fragment: { nodes: [] } }, script: [], module: [] } });
      c.output = c.compile().replace('    ()\n}', `    // ${id}: converter failed\n    kit.todo(mut v, "\${p.k_}${info.ns}", "${id} ${info.ns}")\n}`);
    }
    this.types.scope = scope;
    this.busy.delete(file);
    this.done.set(file, c);
    return c;
  }
}
function parseSvelte_css(code) {
  const wrapped = `<style>${code.replace(/<\/style/g, '')}</style>`;
  return { code: wrapped, sheet: parseCss(wrapped, { modern: true }).css.children };
}
import { parse as parseCss } from 'svelte/compiler';

function routeOf(project, file) {
  if (!project.sveltekit) return '/' + project.done.get(file).ns;
  const dir = path.relative(path.join(project.root, 'src/routes'), path.dirname(file)).split(path.sep).filter((s) => !/^\(.*\)$/.test(s)).join('/');
  return '/' + dir;
}

function mainBlood(project) {
  const layouts = new Map(), pages = [];
  for (const f of project.entries) {
    const c = project.compile(f);
    if (project.sveltekit && f.endsWith('+layout.svelte')) layouts.set(path.dirname(f), c);
  }
  const used = new Set([...project.infos.values()].flatMap((i) => [...i.imports.values()].map((x) => x.component)));
  for (const f of project.entries) {
    if (project.sveltekit ? !f.endsWith('+page.svelte') : used.has(f)) continue;
    const route = routeOf(project, f);
    if (route.includes('[')) project.gap({ kind: 'route', severity: 'high', file: path.relative(project.root, f), line: 1, source: route, note: `dynamic route ${route} gets no parameters`, blood: 'src/main.blood:draw' });
    const chain = [];
    for (let d = path.dirname(f); project.sveltekit && d.startsWith(path.join(project.root, 'src/routes')); d = path.dirname(d)) if (layouts.has(d)) chain.unshift(layouts.get(d));
    pages.push({ route, c: project.done.get(f), chain });
  }
  pages.sort((a, b) => (a.route < b.route ? -1 : 1));
  const units = [...new Set(pages.flatMap((p) => [...p.chain, p.c]))];
  const variant = new Map(units.map((c, i) => [c, `C${i}`]));
  const props = (c) => `app.${c.ns}.Props { ${c.usesPath ? 'path_: s.route.clone()' : ''} }`;
  const wrap = (c) => `{ move m => match move m { ${c.bubbles.has('OutGo') ? '.OutGo(to) => Msg.Go(to.clone()), ' : ''}${c.bubbles.has('OutDark') ? '.OutDark => Msg.ToggleDark, ' : ''}other => Msg.${variant.get(c)}(move other) } }`;
  const call = (chain, depth) => {
    const [c, ...rest] = chain;
    const args = `s.${c.ns}, ${props(c)}, th, mut v, ${wrap(c)}`;
    if (!c.hasChildren) return [`app.${c.ns}.draw(${args})`];
    const inner = rest.length ? call(rest, depth + 1) : ['()'];
    return [`app.${c.ns}.draw(${args}, { mut v =>`, ...inner.map((l) => '    ' + l), '})'];
  };
  const body = pages.flatMap((p, i) => [`${i ? '} else if' : 'if'} s.route == ${str(p.route)} {`, ...call([...p.chain, p.c], 0).map((l) => '    ' + l)]);
  if (body.length) body.push('} else {', '    kit.todo(mut v, "nf", "No page for ${s.route}")', '}');
  const first = pages.find((p) => p.route === '/')?.route ?? pages[0]?.route ?? '/';
  return `namespace app

@derive(Eq) pub enum Msg { Go(str), ToggleDark${units.map((c) => `, ${variant.get(c)}(app.${c.ns}.Msg)`).join('')} }

@derive(Eq, std.Json) pub struct State {
    pub dark: bool = false
    pub route: str = ${str(first)}
${units.map((c) => `    pub ${c.ns}: app.${c.ns}.State = app.${c.ns}.State {}\n`).join('')}}

pub fn on(mut s: State, move msg: Msg) {
    match move msg {
        .Go(to) => { s.route = move to }
        .ToggleDark => { s.dark = !s.dark }
${units.map((c) => `        .${variant.get(c)}(m) => { app.${c.ns}.on(mut s.${c.ns}, ${props(c)}, move m) }\n`).join('')}    }
}

pub fn draw(s: State, mut v: kit.View<Msg>) {
    let th = app.theme.theme(s.dark)
    kit.scroll(mut v, "app", kit.Style { bg: th.bg, fg: th.fg }) { mut v =>
${(body.length ? body : ['()']).map((l) => '        ' + l).join('\n')}
    }
}
`;
}

/** Converts `input` into the project directory `out`. */
export function convert({ input, out }) {
  const project = new Project(input);
  out = path.resolve(out);
  for (const f of project.entries) project.load(f);
  const main = mainBlood(project);
  const generated = new Map([['src/main.blood', main]]);
  for (const c of project.done.values()) generated.set(`src/${c.ns}.blood`, c.output);
  generated.set('src/theme.blood', project.theme.emit());
  generated.set('src/types.blood', project.types.emit());

  const manifestFile = path.join(out, '.svelte-blood/manifest.json');
  const old = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')).files : {};
  const kept = [], manifest = {};
  for (const [rel, text] of generated) {
    const file = path.join(out, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    manifest[rel] = sha(text);
    if (current !== null && current !== text && sha(current) !== old[rel]) {
      fs.writeFileSync(file + '.new', text);
      kept.push(rel);
    } else {
      fs.writeFileSync(file, text);
      fs.rmSync(file + '.new', { force: true });
    }
  }
  fs.mkdirSync(path.dirname(manifestFile), { recursive: true });
  const routes = [...main.matchAll(/s\.route == "([^"]*)"/g)].map((m) => m[1]);
  fs.writeFileSync(manifestFile, JSON.stringify({ files: manifest, gaps: project.gaps, routes }, null, 2));
  fs.writeFileSync(path.join(out, 'HANDOFF.md'), handoff(project.gaps));
  fs.writeFileSync(path.join(out, 'AGENTS.md'), AGENTS);
  return { out, gaps: project.gaps, kept, routes, files: [...generated.keys()] };
}
