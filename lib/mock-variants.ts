import { criteriaFor } from "./ege-criteria";
import type { MockAttemptItem } from "./mock-attempt-format";
import { buildPools } from "./mock-exam";
import { referenceItems } from "./mock-reference";
import { REFERENCE_VARIANT } from "./mock-reference-id";
import type { Problem } from "./types";

/** The previous bank has no verified equivalents for the new slots 12 and 16. */
const previousSlots = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, null, 14, 15, 16, null, 18, 19, 20];

export function newMockItems(bank: Problem[], variant: number, part2: boolean): MockAttemptItem[] {
  const reference = referenceItems(part2);
  if (variant === REFERENCE_VARIANT) return reference;
  const pools = buildPools(bank.map((problem) => ({ ...problem, egeTaskNumber: problem.egeTaskNumber })));
  const byId = new Map(bank.map((p) => [p.id, p]));
  const used = new Set<string>();
  return reference.map((item) => {
    const oldSlot = previousSlots[item.n - 1];
    if (oldSlot == null) return item;
    const pool = (pools.get(oldSlot) ?? []).filter((id) => !used.has(id));
    const problem = byId.get(pool[(variant - 2) % pool.length]);
    if (!problem) return item;
    used.add(problem.id);
    return {
      n: item.n,
      problemId: problem.id,
      reference: { problem, maxPoints: item.reference!.maxPoints, criteria: criteriaFor(oldSlot) ?? [] },
    };
  });
}
