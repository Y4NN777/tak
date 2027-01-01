import { mkdtempSync,readFileSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it,expect,afterEach,vi } from "vitest";
import { openLocal } from "../src/cli/local.js";

const homes:string[]=[];
const accept=async()=>{};
function setup(){
  const home=mkdtempSync(join(tmpdir(),"tak-memory-"));
  homes.push(home);
  const local=openLocal(home,"project");
  local.interactive.handle("codex",{session:"one",kind:"SessionStart",turn:null});
  return {home,local,m:local.memory,key:local.interactive.list()[0]!.generation};
}
afterEach(()=>{vi.useRealTimers();for(const home of homes.splice(0))rmSync(home,{recursive:true,force:true});});

it("never grants observation on discovery and isolates search by project",async()=>{
  const {home,local,m,key}=setup();
  expect(m.read(key).mode).toBe("A");
  await m.start(key,"B",5,[],accept);
  m.ingest(key,"prompt","Visible question","turn1");
  m.ingest(key,"prompt","Visible question","turn1");
  m.ingest(key,"reply","Private reply?","turn1");
  expect(m.read(key,"visible").events).toHaveLength(1);
  expect(m.read(key).events).toHaveLength(2);
  expect(m.read(key).events[1]?.content).toBe("question");
  const other=openLocal(home,"other");
  expect(()=>other.memory.read(key)).toThrow();
  other.close();
  local.close();
  expect(readFileSync(join(home,"tak.sqlite")).includes("Private reply")).toBe(false);
});

it("fences in-flight inputs and erases derived views across restart",async()=>{
  const {home,local,m,key}=setup();
  await m.start(key,"B",10,[],accept);
  m.ingest(key,"prompt","Transient question",null);
  const concurrent=openLocal(home,"project");
  await concurrent.memory.revoke(key,accept);
  m.ingest(key,"prompt","Delayed input",null);
  concurrent.close();
  local.close();
  const reopened=openLocal(home,"project");
  expect(reopened.memory.read(key).events).toEqual([]);
  reopened.close();
  for(const token of ["Transient question","Delayed input"])
    expect(readFileSync(join(home,"tak.sqlite")).includes(token)).toBe(false);
});

it("purges expired data and rejects stale confirmation when project restrictions change",async()=>{
  vi.useFakeTimers();
  const {home,local,m,key}=setup();
  await expect(m.start(key,"C",5,[],async()=>{await m.deny(["reply"],accept);})).rejects.toThrow("STALE");
  await m.start(key,"D",1,["prompt","reply"],accept);
  expect(m.read(key).fields).toEqual(["prompt"]);
  m.ingest(key,"reply","Never retained",null);
  m.ingest(key,"prompt","About to expire",null);
  local.close();
  vi.advanceTimersByTime(60000);
  const reopened=openLocal(home,"project");
  expect(reopened.memory.read(key).events).toEqual([]);
  reopened.close();
  expect(readFileSync(join(home,"tak.sqlite")).includes("About to expire")).toBe(false);
});

it("blocks old session generations and forgets an individual source",async()=>{
  const {local,m,key}=setup();
  await m.start(key,"C",1,[],accept);
  m.ingest(key,"prompt","first",null);
  m.ingest(key,"prompt","second",null);
  await m.forget(key,m.read(key).events[0]!.id,accept);
  local.interactive.handle("codex",{session:"one",kind:"SessionStart",turn:null});
  m.ingest(key,"prompt","old generation",null);
  expect(m.read(key).events.map(e=>e.content)).toEqual(["second"]);
  expect(m.read(local.interactive.list()[0]!.generation).mode).toBe("A");
  local.close();
});

it("withholds unmatched replies and echoes of filtered prompts",async()=>{
  const {local,m,key}=setup();
  await m.start(key,"C",1,[],accept);
  m.ingest(key,"reply","before activation","outside");
  m.ingest(key,"prompt","password: privateValue","sensitive");
  m.ingest(key,"reply","privateValue","sensitive");
  expect(m.read(key).events.map(e=>e.content)).toEqual([null,null,null]);
  local.close();
});

it("does not resurrect a forgotten prompt through its reply on repeated delivery",async()=>{
  const {local,m,key}=setup();
  await m.start(key,"C",2,[],accept);
  m.ingest(key,"prompt","personal detail","one");
  m.ingest(key,"reply","echo personal detail","one");
  await m.forget(key,m.read(key).events[0]!.id,accept);
  m.ingest(key,"prompt","personal detail","one");
  expect(JSON.stringify(m.read(key))).not.toContain("personal detail");
  local.close();
});

it("does not keep a reply to an unnumbered forgotten prompt or erase the next turn",async()=>{
  const {local,m,key}=setup();
  await m.start(key,"C",1,[],accept);
  for(const text of ["first","second"]){
    m.ingest(key,"prompt",text,null);
    m.ingest(key,"reply",text,null);
  }
  await m.forget(key,m.read(key).events[0]!.id,accept);
  expect(m.read(key).events.map(e=>e.content)).toEqual(["second","second"]);
  local.close();
});

it("rejects an offline entry that crossed a consent change",async()=>{
  const {local,m,key}=setup();
  await m.start(key,"C",1,[],accept);
  await expect(m.add(key,"prompt",async()=>{
    await m.revoke(key,accept);
    await m.start(key,"B",2,[],accept);
    return "late";
  })).rejects.toThrow("STALE");
  expect(m.read(key).events).toEqual([]);
  local.close();
});
