import { expect, it } from "vitest";
import { base, cases, score, schedule, material } from "../benchmarks/packaging-task.js";

it("pairs each workload with the same obligations and reverses exposure",async()=>{
  const rows = schedule();
  expect(rows).toHaveLength(16);
  for (const agent of ["claude","codex"]) {
    const orders = cases.map(task=>rows.filter(r=>r.agent===agent && r.task===task).map(r=>r.arm));
    expect(orders[0]).toEqual(orders[1]!.reverse());
    expect(new Set(orders[0])).toEqual(new Set(["native","json","markdown","toon"]));
  }
  for (const row of rows) {
    const { prompt, mandatory } = await material(row);
    expect(mandatory).toBe(true);
    for (const value of [base,...row.task.required,...row.task.excluded]) expect(prompt).toContain(value);
    expect(prompt).not.toContain(process.cwd());
  }
});

it("checks private scope, base revision and real packed members independently",async()=>{
  for (const task of cases) {
    const files = task.required;
    const good = {base, private:true, files};
    expect(await score(task,JSON.stringify(good))).toMatchObject({verdict:"pass",packed:true});
    for (const change of [{base:"latest"},{private:false},{files:files.slice(1)},
      {files:[...files,files[0]]},{files:[...files,task.excluded[0]]},{files:["../outside"]},{scripts:{}}]) {
      expect((await score(task,JSON.stringify({...good,...change}))).verdict).toBe("fail");
    }
    expect((await score(task,"not JSON")).verdict).toBe("fail");
  }
},30_000);
