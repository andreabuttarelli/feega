import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const importedNames = (file: string): string[] => {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);

  return source.statements.filter(ts.isImportDeclaration).flatMap((declaration) => {
    const clause = declaration.importClause;
    const bindings = clause?.namedBindings;
    const named = bindings && ts.isNamedImports(bindings) ? bindings.elements.map((element) => element.name.text) : [];
    const star = bindings && ts.isNamespaceImport(bindings) ? [bindings.name.text] : [];

    return [...(clause?.name ? [clause.name.text] : []), ...named, ...star];
  });
};

describe('cli.ts imports', () => {
  it('never imports two different things under one name, or the bundler renames one and the sandbox host stops sharing', () => {
    const names = importedNames(join(__dirname, 'cli.ts'));
    const repeated = names.filter((name, at) => names.indexOf(name) !== at);

    expect(repeated).toEqual([]);
  });
});
