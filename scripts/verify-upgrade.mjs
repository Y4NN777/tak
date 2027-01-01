// Invoke only with trusted, installed schema-7 through schema-13 and candidate schema-14 package directories.
import assert from "node:assert/strict";
import {writeFileSync, mkdtempSync, rmSync} from "node:fs";
import {resolve, join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {createRequire} from "node:module";

const [, , previous, candidate] = process.argv;
const load = (root, module) => import(pathToFileURL(resolve(root,"dist/src",module+".js")));
const old = await load(previous,"cli/local");
const next = await load(candidate,"cli/local");
const {Verification} = await load(previous,"application/verification");
const {Controller} = await load(previous,"application/controller");
const Database = createRequire(resolve(candidate,"package.json"))("better-sqlite3");
const project = mkdtempSync(join(tmpdir(),"tak upgrade "));
const home = join(project,"state");
const approveFixture = async () => {};

async function seed(local, interrupted) {
  const {missions:m, knowledge:k} = local;
  const draft = m.propose(m.prepare("Repair parsing"), {
    result:"Fix parsing", constraints:["Preserve API"],
    criteria:["Contract","Boundary"].map(condition=>({condition,method:"vitest example.test.ts",evidenceScope:"files:example.test.ts"})),
  });
  const session = crypto.randomUUID();
  const link = m.link(m.confirm(draft,draft.digest),session);
  const source = k.capture(link,{origin:"prompt",content:"Keep signature"},
    {key:"signature",value:"preserve",scope:"mission"});
  const saved = interrupted ? source : k.decide(source,source.digest,"mission");
  const {id} = saved;
  k.capture(saved,{origin:"progress",content:JSON.stringify({revision:"a",summary:"Fix pending"})});
  const [a,b] = m.inspect(id).active.goal.criteria;
  // Synthetic evidence exercises persistence, not the underlying project.
  for (const [criterion,outcome] of [[a,"pass"],[b,"fail"]]) {
    const checks = new Verification(k,async()=>({outcome,reason:"fixture"}));
    await checks.check(id,criterion.id,approveFixture);
  }
  if (interrupted) {
    const cause = await local.observations.append(id,{schemaVersion:1,kind:"claude-result",intentRevision:1,
      result:{type:"result",session_id:session,uuid:crypto.randomUUID(),is_error:false,result:"Stopped"}});
    const controller = new Controller(k,local.observations,{
      interruptible:false,refresh:async()=>"fixture",start(){throw Error("interrupted");},
    });
    await controller.authorize(id,cause.id,2,2,approveFixture);
    assert.equal((await controller.send(id,cause.id,approveFixture)).status,"unknown");
  }
  return {id,source:source.source};
}

function snapshot(local,id) {
  const {mission,decisions} = local.knowledge.view(id);
  const evidence = local.missions.store.evidence(id);
  assert.equal(decisions.length,1);
  assert.equal(evidence.length,2);
  return {id:mission.id, head:mission.head, decisions, evidence, attempts:local.missions.read(id).attempts};
}

let local, db;
try {
  writeFileSync(join(project,"example.test.ts"),"fixture");
  local = old.openLocal(home,project);
  const active = await seed(local,false);
  const pending = await seed(local,true);
  const state = () => [active,pending].map(({id})=>snapshot(local,id));
  const before = state();
  local.close();
  db = new Database(join(home,"tak.sqlite"));
  const version = () => db.prepare("SELECT MAX(version) FROM schema_migrations").pluck().get();
  const initial=version();
  assert([7,8,9,10,11,12,13].includes(initial));
  db.exec("CREATE TRIGGER fail_upgrade BEFORE INSERT ON schema_migrations BEGIN SELECT RAISE(ABORT,'fixture failure'); END");
  assert.throws(()=>next.openLocal(home,project),/fixture failure/);
  assert.equal(version(),initial);
  assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name='active_intervals'").get(),undefined);
  local = old.openLocal(home,project);
  assert.deepEqual(state(),before);
  local.close();
  db.exec("DROP TRIGGER fail_upgrade");
  local = next.openLocal(home,project);
  assert.equal(version(),14);
  assert.deepEqual(state(),before);
  assert.equal(local.control.status(active.id).state,"active");
  assert.equal(local.control.status(pending.id).next,"reconcile");
  const {approval} = local.control.deletion(active.id,active.source);
  local.control.forget(active.id,active.source,approval);
  local.close();
  local = next.openLocal(home,project);
  assert.equal(local.knowledge.view(active.id).decisions.length,0);
  assert.deepEqual(snapshot(local,pending.id),before[1]);
  console.log(initial+" -> rollback -> 14: active, interrupted, scoped deletion OK");
} finally {
  local?.close();
  db?.close();
  rmSync(project,{recursive:true,force:true});
}
