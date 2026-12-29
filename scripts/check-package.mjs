// Check the actual tar listing against the staged checkout, independently of dist/.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync("package.json", "utf8"));
const expected = new Set(["package/package.json", "package/README.md", "package/LICENSE", "package/NOTICE", "package/dist/src/main.js"]);
for (const path of manifest.files) {
  if (path.startsWith("docs/")) expected.add("package/" + path);
}
const tracked = execFileSync("git", ["ls-files", "-z", "--", "src", "migrations", "fixtures/expiry"], {
  encoding: "utf8", timeout: 5000,
});
for (const path of tracked.split("\0")) {
  if (path.startsWith("src/") && path.endsWith(".ts") && !path.endsWith(".d.ts")) {
    const output = "package/dist/" + path.slice(0,-3) + ".js";
    expected.add(output);
    expected.add(output + ".map");
  } else if (/^migrations\/\d+_\w+\.sql$/.test(path) ||
             /^fixtures\/expiry\/(auth\.ts|goal\.json|boundary\.test\.ts\.in|contract\.test\.ts\.in)$/.test(path)) {
    expected.add("package/" + path);
  }
}
const listing = readFileSync(0, "utf8").replace(/\n$/, "");
for (const path of listing.split("\n")) {
  if (!expected.delete(path)) {
    console.error("Unexpected or duplicate archive member", JSON.stringify(path));
    process.exitCode = 1;
  }
}
for (const path of expected) {
  console.error("Missing archive member", JSON.stringify(path));
  process.exitCode = 1;
}
