import {expect,it} from "vitest";
import {readFileSync} from "node:fs";
const modulePath="../scripts/artifacts.mjs";
const {packages}=await import(modulePath);
const root=JSON.parse(readFileSync("package.json","utf8"));
const sha="a".repeat(40);

it("pins both adapters to one core revision and schema",()=>{
  const [core,claude,codex]=packages(root,sha,["001_init.sql","002_more.sql"]);
  expect(core.name).toBe("@they4nn777/tak");
  expect(core.bin.tk).toBe("dist/src/main.js");
  expect(root.private).toBe(true);
  expect(core.scripts).toBeUndefined();
  expect([claude.tak.host,codex.tak.host]).toEqual(["claude","codex"]);
  for(const adapter of [claude,codex]){
    expect(adapter.peerDependencies).toEqual({[core.name]:core.version});
    expect(adapter.tak).toMatchObject({revision:sha,schema:2,core:core.version});
    expect(adapter.private).toBe(true);
    expect(adapter.dependencies).toBeUndefined();
    expect(adapter.tak.hostVersion).toMatch(/^\d+\.\d+\.\d+$/);
  }
  expect(()=>packages(root,sha,["001_init.sql","003_gap.sql"])).toThrow();
});

it("rejects private material, absolute paths and archive drift",async()=>{
  const {inspect,inventory}=await import(modulePath);
  expect(inspect("LICENSE","public")).toBeUndefined();
  for (const text of ["/home/me/tak","C:\\Users\\me\\tak","npm_"+"a".repeat(36),"-----BEGIN PRIVATE KEY-----"])
    expect(()=>inspect("README.md",text)).toThrow();
  const files=["LICENSE","NOTICE"];
  expect(()=>inventory(files,["LICENSE","NOTICE","state.sqlite"])).toThrow();
  expect(()=>inventory(files,["LICENSE","LICENSE"])).toThrow();
  expect(()=>inventory(files,["NOTICE"])).toThrow();
});

it("excludes unrelated source files even if Git tracks them",async()=>{
  const {runtimeFiles}=await import(modulePath);
  const emitted=["dist/src/main.js","dist/src/hook.js"];
  expect(runtimeFiles(["src/main.ts","src/hook.ts","src/local-notes.ts"],emitted)).toEqual(emitted);
  expect(()=>runtimeFiles(["src/main.ts"],["dist/src/unknown.js"])).toThrow();
});

it("rejects absolute build paths and authenticated registry URLs",async()=>{
  const {inspect}=await import(modulePath);
  for(const value of ["/mnt/work/tak","https://user:pass@example.invalid/pkg","C:\\work\\project"])
    expect(()=>inspect("package.json",value)).toThrow();
});

it("requires an exact review of every installed dependency and declared license", async()=>{
  const {reviewRuntime}=await import(modulePath);
  const lock=JSON.parse(readFileSync("package-lock.json","utf8"));
  const notices=reviewRuntime(lock);
  expect(notices).toContain("typescript@5.9.3 (Apache-2.0)");
  expect(notices).toContain("better-sqlite3@13.2.0 (MIT)");
  expect(notices).not.toContain("vitest@");
  for (const change of [{version:"9.9.9"},{license:"unknown"},{dev:true}]) {
    const other=structuredClone(lock);
    Object.assign(other.packages["node_modules/base64-js"],change);
    expect(()=>reviewRuntime(other)).toThrow();
  }
  lock.packages["node_modules/extra"]={version:"1",license:"MIT"};
  expect(()=>reviewRuntime(lock)).toThrow();
});
