import { expect, it } from "vitest";
import { goalSchema } from "../src/domain/intent.js";

it("requires two to eight different explicit source paths and preserves the legacy form", () => {
  const goal = { result:"fix", criteria:[{condition:"test",method:"vitest a.test.ts"}] };
  const files = ["src/api/auth.ts","policy.ts"];
  expect(goalSchema.parse({...goal,editableFiles:files}).editableFiles).toEqual(files);
  expect(goalSchema.parse({...goal,editableFile:"auth.ts"}).editableFile).toBe("auth.ts");
  for (const editableFiles of [[],["a.ts"],["a.ts","a.ts"],Array.from({length:9},(_,i)=>"a"+i+".ts"),
    ...["../a.ts","a.test.ts","/x.ts","lib/../a.ts","node_modules/a.ts","src/.git/x.ts","tests/a.ts"].map(p=>[p,"b.ts"])]) {
    expect(goalSchema.safeParse({...goal,editableFiles}).success).toBe(false);
  }
  expect(goalSchema.safeParse({...goal,editableFiles:files,editableFile:"a.ts"}).success).toBe(false);
});
