export function limits(max:number,repeat:number) {
  if (!Number.isSafeInteger(max) || max < 1 || max > 8 ||
      !Number.isSafeInteger(repeat) || repeat < 1 || repeat > max) throw Error("INVALID_LIMIT");
  return {max,repeat};
}

type Progress = ReturnType<typeof limits> & {
  used:number; equivalent:number; cycle:boolean;
  verified:boolean; uncertain:boolean; regression:boolean;
};

export function decide(p:Progress) {
  if (p.uncertain) return "inconclusive";
  if (p.regression) return "regression";
  if (p.verified) return "verified";
  if (p.cycle) return "cycle";
  if (p.equivalent >= p.repeat) return "repetition-limit";
  if (p.used >= p.max) return "budget-exhausted";
  return "continue";
}
