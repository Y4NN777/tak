import { chmodSync, linkSync, mkdirSync, readdirSync, realpathSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { digest } from "../application/missions.js";
import { sourcePath } from "../domain/intent.js";
import { source } from "./workspace.js";

type Snapshot = ReturnType<typeof source>;

function checkTree(dir:string, files:string[]) {
  const allowed = new Set(files);
  for (const file of files) {
    for (let parent = dirname(file); parent !== "."; parent = dirname(parent)) allowed.add(parent);
  }
  function visit(relative:string) {
    for (const entry of readdirSync(join(dir,relative),{withFileTypes:true})) {
      const path = join(relative,entry.name);
      if (!allowed.delete(path)) throw Error("UNEXPECTED_FILES");
      if (entry.isDirectory()) visit(path);
      else if (!entry.isFile()) throw Error("INVALID_SOURCE");
    }
  }
  visit("");
  if (allowed.size) throw Error("MISSING_FILES");
}

export function batch(root:string, files:string[]) {
  const entries = files.map((file,index) => ({
    file:sourcePath.parse(file), before:source(root,file), old:"old"+index+".ts", next:"new"+index+".ts",
  }));
  const current = new Map<string,Snapshot>();
  const guard = () => {
    for (const {file,before} of entries) {
      if (digest(source(root,file)) !== digest(current.get(file) ?? before)) throw Error("WORKSPACE_CHANGED");
    }
  };
  let backup: string | undefined;
  function finish() {
    if (!backup) return;
    for (const {old,before} of entries) {
      if (digest(source(backup,old)) !== digest(before)) throw Error("BACKUP_CHANGED");
    }
    for (const {old} of entries) unlinkSync(join(backup,old));
    rmdirSync(backup);
    backup = undefined;
  }
  return {
    guard, finish,
    original:Object.fromEntries(entries.map(e=>[e.file,e.before.text])),
    stage(dir:string) {
      for (const {file,before} of entries) {
        const path = join(dir,file);
        mkdirSync(dirname(path),{recursive:true,mode:0o700});
        writeFileSync(path,before.text,{flag:"wx",mode:0o600});
      }
    },
    apply(dir:string,operation:string,checkInputs:()=>void) {
      checkTree(dir,files);
      const changes = entries.map(e=>{
        const text = source(dir,e.file).text;
        if (text === e.before.text) throw Error("NO_EDIT");
        return {...e,text};
      });
      guard();
      const folder = join(root,".tak-edit-"+z.uuid().parse(operation));
      mkdirSync(folder,{mode:0o700});
      const moved: typeof changes = [];
      const staged = new Set<string>();
      try {
        for (const {next,before,text} of changes) {
          const temp = join(folder,next);
          writeFileSync(temp,text,{flag:"wx",mode:0o600});
          staged.add(temp);
          chmodSync(temp,before.mode);
        }
        for (const change of changes) {
          checkInputs();
          guard();
          const {file,before,old,next} = change;
          const path = join(root,file), temp = join(folder,next);
          const expected = source(folder,next);
          if (expected.text !== change.text || expected.mode !== before.mode) throw Error("STAGED_FILE_CHANGED");
          renameSync(path,join(folder,old));
          moved.push(change);
          if (digest(source(folder,old)) !== digest(before)) throw Error("WORKSPACE_CHANGED");
          // Publish without replacing a file concurrently created at the original path.
          linkSync(temp,path);
          unlinkSync(temp);
          staged.delete(temp);
          current.set(file,expected);
        }
        checkInputs();
        guard();
        backup = folder;
        return changes.map(({file,before,text})=>({file,before:digest(before.text),after:digest(text)}));
      } catch (error) {
        // Undo only replacements that still belong to this operation.
        let conflict = false;
        for (const {file,old,next} of moved.reverse()) {
          try {
            const path = join(root,file);
            if (realpathSync(dirname(path)) !== dirname(path)) throw Error();
            const installed = current.get(file);
            if (installed) {
              if (digest(source(root,file)) !== digest(installed)) throw Error();
              const displaced = join(folder,next);
              renameSync(path,displaced);
              if (digest(source(folder,next)) !== digest(installed)) {
                linkSync(displaced,path);
                throw Error();
              }
              staged.add(displaced);
            }
            linkSync(join(folder,old),path);
            unlinkSync(join(folder,old));
          } catch { conflict = true; }
        }
        for (const path of staged) unlinkSync(path);
        if (conflict) throw Error("BATCH_INSPECTION_REQUIRED");
        rmdirSync(folder);
        throw error;
      }
    },
  };
}
