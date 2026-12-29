import ts from "typescript";

// Parse one supplied snapshot in memory. Never resolve dependencies or run project code.
function surface(source: string) {
  const file = ts.createSourceFile("api.ts", source, ts.ScriptTarget.Latest, true);
  const options = { noLib: true, noResolve: true };
  const program = ts.createProgram(["api.ts"], options, {
    ...ts.createCompilerHost(options), getSourceFile: name => name === "api.ts" ? file : undefined,
  });
  if (program.getSyntacticDiagnostics().length) throw Error("INVALID_ARTIFACT");
  const printer = ts.createPrinter({ removeComments: true });
  const signatures = new Map<string, string>();
  const overloads = new Set<string>();
  const unknown = new Set<string>();
  let wildcard = false;
  let incomplete = false;
  for (const node of file.statements) {
    if (ts.isExportDeclaration(node) || ts.isExportAssignment(node)) {
      if (ts.isExportDeclaration(node)) {
        if (node.exportClause && ts.isNamedExports(node.exportClause)) {
          for (const spec of node.exportClause.elements) unknown.add(spec.name.text);
        } else wildcard = true;
      }
      incomplete = true;
      continue;
    }
    if (!ts.canHaveModifiers(node) || !ts.getModifiers(node)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isFunctionDeclaration(node) && node.name) {
      // TypeScript callers see the overload declarations, not their implementation.
      if (!node.body) overloads.add(node.name.text);
      else if (overloads.has(node.name.text)) continue;
    }
    if (!ts.isFunctionDeclaration(node) || !node.name || !node.type ||
        node.parameters.some(p => !p.type || p.initializer || !ts.isIdentifier(p.name)) ||
        node.modifiers?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword)) {
      if (ts.isFunctionDeclaration(node) && node.name) unknown.add(node.name.text);
      else wildcard = true;
      incomplete = true;
      continue;
    }
    // Parameter names are local to a positional call. Retain optionality and rest shape.
    const parameters = node.parameters.map((p, i) => ts.factory.updateParameterDeclaration(
      p, p.modifiers, p.dotDotDotToken, p.name.getText(file) === "this" ? p.name : ts.factory.createIdentifier("p" + i),
      p.questionToken, p.type, undefined));
    const signature = ts.factory.createFunctionDeclaration(undefined, undefined, node.name,
      node.typeParameters, parameters, node.type, undefined);
    const name = node.name.text;
    signatures.set(name, (signatures.get(name) ?? "") + printer.printNode(ts.EmitHint.Unspecified, signature, file));
  }
  const uncertain = (name: string) => unknown.has(name) || (wildcard && !signatures.has(name));
  return { signatures, incomplete, uncertain };
}

export function inspectApi(before: string, after: string) {
  const a = surface(before);
  const b = surface(after);
  const names = new Set([...a.signatures.keys(), ...b.signatures.keys()]);
  return {
    changed: [...names].filter(name => !a.uncertain(name) && !b.uncertain(name) &&
      a.signatures.get(name) !== b.signatures.get(name)),
    incomplete: a.incomplete || b.incomplete,
  };
}
