import assert from "node:assert/strict";

const name = "@they4nn777/tak";
export const version = "0.2.0-alpha.1";
// Local qualification targets. Native client installation is tested separately.
const hosts = {claude:"2.1.358",codex:"0.180.0"};

export function packages(root, revision, migrations) {
  assert.match(revision,/^[0-9a-f]{40}$/);
  assert(migrations.length>0 && migrations.every((path,i)=>
    /^\d{3}_[a-z0-9_]+\.sql$/.test(path) && Number(path.slice(0,3))===i+1),"Migration sequence");
  const shared={version,license:"Apache-2.0",type:"module",engines:root.engines};
  const tak={revision,core:version,schema:migrations.length};
  return [
    {...shared,name,tak,bin:{tk:"dist/src/main.js"},dependencies:root.dependencies},
    ...Object.entries(hosts).map(([host,hostVersion])=>({
      ...shared,name:name+"-"+host,private:true,peerDependencies:{[name]:version},
      tak:{...tak,host,hostVersion},exports:"./adapter.js",
    })),
  ];
}

export function inspect(path,text) {
  const local=/(?:\/(?:home|Users|root|tmp|mnt|workspace|opt|Volumes|private\/var|var\/tmp)\/|file:\/\/|\b[A-Za-z]:[\\/]+)/i;
  const credential=/https?:\/\/[^\s/]+@|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:npm_|gh[pousr]_|github_pat_|sk-)[\w-]{20,}|_authToken\s*=/;
  assert(!local.test(text) && !credential.test(text),"Unexpected private material in "+path);
}

export function inventory(expected,actual) {
  assert.deepEqual([...actual].sort(),[...expected].sort(),"Archive member mismatch");
}

export function runtimeFiles(sources,emitted) {
  const tracked=new Set(sources.map(p=>"dist/"+p.replace(/\.ts$/,".js")));
  assert(emitted.includes("dist/src/main.js") && emitted.every(p=>tracked.has(p)),"Unexpected compiler output");
  return emitted;
}
