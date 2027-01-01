import {it,expect} from "vitest";
import {advance,initial,type Change} from "../src/domain/request-path.js";

const root=crypto.randomUUID(), first=crypto.randomUUID(), second=crypto.randomUUID();
const event=(kind:Change["kind"],ref:string|null=null,path:string=root):Change=>
  ({id:crypto.randomUUID(),kind,path,ref});

it("separates side questions and steering from queue, interruption and explicit resumption",()=>{
  const queued=advance(initial(root),event("queue"));
  expect(queued.phase).toBe("queued");
  const work=advance(queued,event("resume","manual"));
  const side=advance(work,event("side",first));
  const stopped=advance(side,event("interrupt"));
  const steered=advance(stopped,event("steer",second));
  expect(steered.phase).toBe("interrupted");
  expect(advance(steered,event("compact")).phase).toBe("interrupted");
  expect(()=>advance(steered,event("resume"))).toThrow();
  expect(advance(steered,event("resume","manual")).phase).toBe("working");
});

it("forks siblings without accepting late changes to the abandoned branch",()=>{
  const one=advance(initial(root),{...event("fork",root),id:first});
  const two=advance(one,{...event("fork",root,first),id:second});
  expect(two.path).toBe(second);
  expect(two.ancestors).toEqual([root]);
  expect(two.phase).toBe("interrupted");
  expect(()=>advance(two,event("steer",root,first))).toThrow("STALE_PATH");
  expect(()=>advance(two,event("fork",first,second))).toThrow("INVALID_PARENT");
});

it.each(["cancel","replace","answer"] as const)("keeps %s terminal",kind=>{
  const end=advance(initial(root),event(kind,kind==="replace"?first:null));
  expect(end.terminal).toBe(true);
  expect(()=>advance(end,event("resume","manual"))).toThrow("CLOSED");
});
