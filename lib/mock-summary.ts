import type { MockAttemptRow } from "./mock-queries";

export function summarizeMockVariant(attempts: MockAttemptRow[], variant: number) {
  const mine = attempts.filter((a) => a.variant === variant);
  const finished = mine.filter((a) => a.finishedAt && a.testScore !== null);
  const comparable = finished.filter((a) => a.mode !== "part1");
  return {
    tries: mine.length,
    last: finished[0]?.testScore ?? null,
    lastPart1: finished[0]?.mode === "part1",
    best: comparable.length ? Math.max(...comparable.map((a) => a.testScore!)) : null,
    bestPart1: finished.some((a) => a.mode === "part1")
      ? Math.max(...finished.filter((a) => a.mode === "part1").map((a) => a.testScore!)) : null,
  };
}
