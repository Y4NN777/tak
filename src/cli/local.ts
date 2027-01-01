import {AlignmentWindow} from "../application/window.js";
import {Drafts} from "../application/drafts.js";
import {Prompts} from "../application/prompts.js";
import {LocalAttention} from "../adapters/storage/attention.js";
import {Attention} from "../application/attention.js";
import { RequestEvents } from "../adapters/storage/request-events.js";
import { SqliteRequests } from "../adapters/storage/requests.js";
import { SqliteMemory } from "../adapters/storage/memory.js";
import { Interactive } from "../application/interactive.js";
import { SqliteSessions } from "../adapters/storage/interactive.js";
import { identity } from "../adapters/identity.js";
import { runVitest } from "../adapters/check.js";
import { Verification } from "../application/verification.js";
import { alignment } from "../application/alignment.js";
import { Observations } from "../application/observations.js";
import { SqliteObservations } from "../adapters/storage/observations.js";
import { SqliteJournal } from "../adapters/storage/journal.js";
import { Contexts } from "../application/contexts.js";
import { chmodSync, existsSync, lstatSync, mkdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Missions } from "../application/missions.js";
import { Knowledge } from "../application/knowledge.js";
import { Control } from "../application/control.js";
import { SqliteStore } from "../adapters/storage/store.js";
import { applyMigrations, openDatabase } from "../storage/database.js";

export function openLocal(
  directory = process.env.TAK_HOME ?? join(homedir(), ".local", "share", "tak"),
  project = realpathSync(process.cwd()),
) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const stat = lstatSync(directory);
  if (!stat.isDirectory() || stat.uid !== process.getuid?.() || (stat.mode & 0o077)) {
    throw Error("PRIVATE_DIRECTORY_REQUIRED");
  }
  const path = join(directory, "tak.sqlite");
  if (existsSync(path) && !lstatSync(path).isFile()) throw Error("INVALID_DATABASE");
  const db = openDatabase(path);
  try {
    chmodSync(path, 0o600);
    const migrations = import.meta.url.endsWith(".ts") ? "../../migrations/" : "../../../migrations/";
    applyMigrations(db, fileURLToPath(new URL(migrations, import.meta.url)));
    const owner = `uid:${stat.uid}`;
    const missions = new Missions(new SqliteStore(db), owner, project, identity);
    const knowledge = new Knowledge(missions);
    const control = new Control(knowledge);
    const contexts = new Contexts(knowledge, new SqliteJournal(db));
    const observations = new Observations(knowledge, contexts, new SqliteObservations(db));
    const sessions=new SqliteSessions(db,missions.scope);
    const events=new RequestEvents(db);
    const interactive=new Interactive(knowledge,sessions,new SqliteObservations(db),events.gap.bind(events));
    const list=() => db.prepare("SELECT id FROM missions WHERE owner=? AND project=? ORDER BY rowid")
        .pluck().all(owner, project) as string[];
    const requests=new SqliteRequests(db,knowledge,events,interactive);
    const alignmentWindow=new AlignmentWindow(control,requests,sessions,interactive);
    interactive.window=alignmentWindow;
    const timing=new LocalAttention(db,control,list);
    const memory=new SqliteMemory(db,missions.scope,sessions);
    return {
      missions, knowledge, control,
      requests,timing,attention:new Attention(control,requests,list,timing),
      drafts:new Drafts(control,timing),memory,prompts:new Prompts(memory,requests,control),
      interactive,alignmentWindow,
      verification: new Verification(knowledge, runVitest),
      contexts, observations,
      alignment: (mission: string, id: string) => alignment(knowledge, observations, mission, id),
      list,
      close: () => db.close(),
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
