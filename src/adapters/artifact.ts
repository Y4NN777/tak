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
  let incomplete = false;
  for (const node of file.statements) {
    if (ts.isExportDeclaration(node) || ts.isExportAssignment(node)) {
      incomplete = true;
      continue;
    }
    if (!ts.canHaveModifiers(node) || !ts.getModifiers(node)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (!ts.isFunctionDeclaration(node) || !node.name || !node.type ||
        node.parameters.some(p => !p.type || p.initializer || !ts.isIdentifier(p.name)) ||
        node.modifiers?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword)) {
      incomplete = true;
      continue;
    }
    const signature = ts.factory.createFunctionDeclaration(undefined, undefined, node.name,
      node.typeParameters, node.parameters, node.type, undefined);
    const name = node.name.text;
    signatures.set(name, (signatures.get(name) ?? "") + printer.printNode(ts.EmitHint.Unspecified, signature, file));
  }
  return { signatures, incomplete };
}

export function inspectApi(before: string, after: string) {
  const a = surface(before);
  const b = surface(after);
  const names = new Set([...a.signatures.keys(), ...b.signatures.keys()]);
  return {
    changed: [...names].filter(name => a.signatures.get(name) !== b.signatures.get(name)),
    incomplete: a.incomplete || b.incomplete,
  };
}
