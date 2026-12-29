import { configuredProvider, sendPrepared } from "./inference.js";
import { profileSchema } from "../application/selection.js";
import { prepareLocal } from "../application/context.js";
import { Discovery } from "../application/discovery.js";
import { createInterface } from "node:readline/promises";
import { z } from "zod";
import { actionSchema } from "../application/control.js";
import { openLocal } from "./local.js";

async function input() {
  let data = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) {
    data += chunk;
    if (Buffer.byteLength(data) > 65536) throw Error("LIMIT_REACHED");
  }
  return data;
}

export async function approve(action: string, details: unknown) {
  if (!process.stdin.isTTY || !process.stderr.isTTY) throw Error("INTERACTIVE_APPROVAL_REQUIRED");
  const terminal = createInterface({ input: process.stdin, output: process.stderr });
  try {
    process.stderr.write(JSON.stringify(details, null, 2) + "\n");
    const answer = await terminal.question(`Type ${action} to authorize this exact change: `);
    if (answer !== action) throw Error("NOT_APPROVED");
  } finally {
    terminal.close();
  }
}

export async function missionCommand(args: string[]) {
  const local = openLocal();
  const { missions, knowledge, control } = local;
  try {
    const [operation, target, expected, detail] = args;
    if (operation === "list" && args.length === 1) return local.list();
    if (operation === "create" && args.length === 1) return missions.prepare(await input());
    const id = z.uuid().parse(target);
    if (operation === "evidence" && args.length === 2) return local.verification.inspect(id);
    if (operation === "check" && args.length === 3) return await local.verification.check(id, z.uuid().parse(expected), approve);
    if (operation === "judge" && args.length === 4) {
      return await local.verification.judge(id, z.uuid().parse(expected), z.enum(["pass", "fail"]).parse(detail), approve);
    }
    if (operation === "complete" && expected && args.length === 3) return local.verification.complete(id, expected);
    if (operation === "observe" && args.length === 2) return await local.observations.append(id, JSON.parse(await input()));
    if (operation === "observations" && args.length === 2) return local.observations.list(id);
    if (operation === "align" && args.length === 3) return local.alignment(id, z.uuid().parse(expected));
    if (operation === "prepare" && args.length === 3) {
      const config = profileSchema.parse(JSON.parse(await input()));
      if (config.recipient === "http") config.recipient = configuredProvider().recipient;
      else if (config.recipient !== "local-operator") throw Error("UNSUPPORTED_RECIPIENT");
      return await local.contexts.save(id, config, Number(expected));
    }
    if (operation === "record" && args.length === 3) return local.contexts.read(id, z.uuid().parse(expected));
    if (operation === "send" && args.length === 3) {
      return await sendPrepared(local.contexts, id, z.uuid().parse(expected), approve);
    }
    if (operation === "context" && args.length === 3) return prepareLocal(knowledge, id, Number(expected));
    if (operation === "inspect" && args.length <= 3) return knowledge.view(id, expected);
    if (operation === "status" && args.length === 2) return control.status(id);
    const head = z.coerce.number().int().positive().parse(expected);
    const ref = { id, head };
    if (operation === "propose" && args.length === 3) return missions.propose(ref, JSON.parse(await input()));
    if (operation === "link" && detail && args.length === 4) return missions.link(ref, detail);
    const view = knowledge.view(id);
    if (head !== view.mission.head) throw Error("STALE_REVISION");
    const scope = missions.scope;
    if (operation === "capture" && args.length === 3) {
      return knowledge.capture(ref, JSON.parse(await input()));
    }
    if (args.length === 4) {
      const item = z.uuid().parse(detail);
      if (operation === "discover") return await new Discovery(knowledge).run({ ...ref, source: item });
      if (operation === "edit") return knowledge.edit({ ...ref, decision: item }, JSON.parse(await input()));
      if (operation === "forget") {
        const review = control.deletion(id, item);
        await approve("forget", { scope, ...ref, source: review.source, dependentDecisions: review.count, contexts: review.contextCount });
        return control.forget(id, item, review.approval);
      }
      if (operation === "decide") {
        const candidate = view.candidates.find(c => c.id === item);
        if (!candidate) throw Error("STALE_CANDIDATE");
        const evidence = view.sources.find(s => s.id === candidate.source);
        await approve("confirm " + candidate.rule.scope, { scope, ...ref, candidate, evidence, relations: view.relations });
        return knowledge.decide({ ...ref, decision: item }, candidate.digest, candidate.rule.scope);
      }
      if (operation === "revoke") {
        const decision = view.decisions.find(d => d.id === item && d.mission === id);
        if (!decision) throw Error("UNAUTHORIZED");
        await approve(operation, { scope, ...ref, decision });
        return knowledge.revoke(ref, item);
      }
    }
    if (operation === "confirm" && args.length === 3) {
      const { proposal, digest, original } = view.mission;
      if (!proposal || !digest) throw Error("NO_PROPOSAL");
      await approve(operation, { scope, ...ref, original, proposal, rules: view.decisions, digest });
      return missions.confirm(ref, digest);
    }
    if (args.length !== 3) throw Error("INVALID_INPUT");
    const action = actionSchema.parse(operation);
    await approve(action, { scope, ...ref, status: control.status(id) });
    return control.transition(ref, action);
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) throw Error("INVALID_INPUT");
    throw error;
  } finally {
    local.close();
  }
}
