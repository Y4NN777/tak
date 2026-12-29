export function method(label: string) {
  if (label === "human") return { kind: "human" } as const;
  const file = /^vitest ((?:[\w][\w.-]*\/)*[\w][\w.-]*\.test\.[cm]?[jt]s)$/.exec(label)?.[1];
  return file ? { kind: "vitest", file } as const : { kind: "unsupported" } as const;
}

export type Outcome = "pass" | "fail" | "unavailable";

export function verdict(results: Outcome[]) {
  const pass = results.includes("pass");
  if (results.includes("fail")) return pass ? "contested" : "failed";
  return pass ? "satisfied" : "unknown";
}
