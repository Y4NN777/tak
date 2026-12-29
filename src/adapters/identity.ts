import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { resolve } from "node:path";

// A bounded content snapshot, independent of Git's index and commit date.
export function identity(root: string, scope: string, test?: string, editing?: readonly string[]): string | null {
  const workspace = scope === "current goal artifacts";
  if (!workspace && !scope.startsWith("files:")) return null;
  const paths = workspace ? ["."] : scope.slice(6).split(",");
  if (test) paths.push(test);
  const hash = createHash("sha256");
  let bytes = 0, entries = 0;
  function visit(name: string) {
    // Only the installation guard supplies editing. The evidence snapshot always includes every file.
    if (editing?.includes(name)) return;
    if (++entries > 4096) throw Error();
    const path = resolve(root, name);
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      hash.update(JSON.stringify(["dir", name]));
      for (const child of readdirSync(path).sort()) {
        if (workspace && (child === ".git" || child === "node_modules")) continue;
        visit(name + "/" + child);
      }
    } else {
      bytes += stat.size;
      if (!stat.isFile() || bytes > 32 * 1024 * 1024) throw Error();
      const content = readFileSync(path);
      if (content.length !== stat.size) throw Error();
      hash.update(JSON.stringify(["file", name, stat.mode, content.length])).update(content);
    }
  }
  try {
    for (const name of paths) {
      if (name !== "." && name.split("/").some(p => !p || p === "." || p === "..")) return null;
      const path = resolve(root, name);
      if (realpathSync(path) !== path) return null;
      visit(name);
    }
    return hash.digest("hex");
  } catch { return null; }
}
