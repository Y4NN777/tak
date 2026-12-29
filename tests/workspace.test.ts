import { it, expect } from "vitest";
import { mkdtempSync, writeFileSync, linkSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { goalSchema } from "../src/domain/intent.js";
import { source, install } from "../src/adapters/workspace.js";

it("requires a single ordinary root source name", () => {
  const goal = { result:"repair", criteria:[{condition:"test",method:"vitest a.test.ts"}] };
  expect(goalSchema.parse({...goal,editableFile:"auth.ts"}).editableFile).toBe("auth.ts");
  for (const name of ["../x.ts","a.test.ts","config.js",".hidden.ts","vitest.config.ts","a.ts\n"]) {
    expect(goalSchema.safeParse({...goal,editableFile:name}).success).toBe(false);
  }
});

it("refuses links, non-text, oversized files and stale installs", () => {
  const root = mkdtempSync(join(tmpdir(),"tak-work-"));
  const file = join(root,"auth.ts");
  try {
    for (const body of [Buffer.from([255]),"x".repeat(32000),"","\0"]) {
      writeFileSync(file,body);
      expect(() => source(root,"auth.ts")).toThrow();
    }
    writeFileSync(file,"v1");
    const first = source(root,"auth.ts");
    writeFileSync(file,"v2");
    expect(() => install(root,"auth.ts",first,"new")).toThrow();
    expect(readFileSync(file,"utf8")).toBe("v2");
    install(root,"auth.ts",source(root,"auth.ts"),"v3");
    expect(readFileSync(file,"utf8")).toBe("v3");
    symlinkSync(file,join(root,"sym.ts"));
    expect(() => source(root,"sym.ts")).toThrow();
    linkSync(file,join(root,"hard.ts"));
    expect(() => source(root,"auth.ts")).toThrow();
  } finally { rmSync(root,{recursive:true}); }
});
