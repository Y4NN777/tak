import {it,expect} from "vitest";
import {fixture} from "./turn-fixture.js";
const yes=async()=>{};
it("reviews an exact, editable addition once and leaves the mandate and original intact",async()=>{
  const f=await fixture();
  try{
    const {drafts}=f.local;
    const head=f.m.read(f.id).head;
    const suggestion=drafts.suggest(f.id,"Fix parsing")!;
    expect(suggestion).toMatchObject({addition:"Keep API",reference:{mission:f.id,revision:1}});
    expect(drafts.suggest(f.id,"Fix parsing. Keep API")).toBeNull();
    expect(await drafts.review(suggestion,"decline",yes)).toBe("Fix parsing");
    await expect(drafts.review(suggestion,"edit",async()=>{throw Error("reject");},"New")).rejects.toThrow("reject");
    expect(await drafts.review(suggestion,"edit",yes,"Review API")).toBe("Fix parsing\nReview API");
    expect(await drafts.review(suggestion,"accept",yes)).toBe("Fix parsing\nKeep API");
    expect(f.m.read(f.id).head).toBe(head);
    await drafts.review(suggestion,"mute",yes);
    expect(drafts.suggest(f.id,"retry")).toBeNull();
    await expect(drafts.review(suggestion,"accept",yes)).rejects.toThrow();
  }finally{f.close();}
});
