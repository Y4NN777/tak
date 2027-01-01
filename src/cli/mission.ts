import { routingId } from "../hosts/hooks.js";
import { NativeRun } from "../application/native.js";
import { nativeHost } from "../hosts/native.js";
import { timeline, invalidate, recover, recordRecovery } from "../application/recovery.js";
import { Controller } from "../application/controller.js";
import { propose } from "../application/continuation.js";
import { claudeTurnHost } from "../hosts/continuation.js";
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
    if (operation === "sessions" && args.length === 1) return local.interactive.list();
    const id = z.uuid().parse(target);
    if ((operation === "attach" || operation === "detach") && args.length === 4) {
      return await local.interactive[operation](id,z.enum(["claude","codex"]).parse(expected),routingId.parse(detail),approve);
    }
    if ((operation === "native" && (args.length === 3 || (args.length === 4 && detail === "review"))) ||
        (operation === "repair" && args.length === 5) ||
        (operation === "work" && args.length >= 4 && args.length <= 11)) {
      const agent = z.enum(["claude","codex"]).parse(expected);
      const executable = agent === "claude" ? process.env.TAK_CLAUDE_BIN : process.env.TAK_CODEX_BIN;
      const run = new NativeRun(knowledge, local.observations, nativeHost(agent, executable ?? agent));
      if (operation === "repair") return await run.repair(id,local.verification,Number(detail),Number(args[4]),approve);
      if (operation === "work") return await run.work(id, args.length === 4 ? detail! : args.slice(3), local.verification, approve);
      return await run.run(id, approve, detail === "review");
    }
    const turns = new Controller(knowledge, local.observations, claudeTurnHost(process.env.TAK_CLAUDE_BIN));
    if (operation === "attempts" && args.length === 2) return turns.history(id);
    if (operation === "checkpoints" && args.length === 2) return timeline(knowledge, local.observations, id);
    if (operation === "recover" && args.length <= 3) return recover(knowledge, local.observations, id, expected);
    if (operation === "rebuild" && expected && args.length === 3) {
      return await recordRecovery(knowledge, local.observations, id, expected, approve);
    }
    if (operation === "invalidate" && args.length === 4) {
      return await invalidate(knowledge, id, Number(expected), z.uuid().parse(detail), approve);
    }
    if (operation === "restart" && expected && args.length === 3) return await turns.restart(id, expected);
    if (operation === "reconcile" && args.length === 6) {
      return await turns.reconcile(id, { operation: expected, session: detail, outcome: args[4], reference: args[5] }, approve);
    }
    if (operation === "next" && [3, 4].includes(args.length)) {
      return propose(knowledge, local.observations, id, z.uuid().parse(expected), detail);
    }
    if (operation === "continue" && [3, 4].includes(args.length)) {
      return await turns.send(id, z.uuid().parse(expected), approve, detail);
    }
    if (operation === "automatic" && (args.length === 5 || args.length === 6)) {
      return await turns.authorize(id, z.uuid().parse(expected), Number(detail), Number(args[4]), approve, args.length===6?Number(args[5]):undefined);
    }
    if (operation === "react" && args.length === 2) {
      const event = await local.observations.append(id, JSON.parse(await input()));
      return await turns.send(id, event.id, async () => { throw Error("AUTOMATIC_GRANT_REQUIRED"); });
    }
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
