import type { Attempt } from "./types";

export function mistakeVerdict(attempt: Attempt, maxPoints?: number, selfScore?: number): boolean | null {
  switch (attempt.reviewStatus) {
    case "pending": return null;
    case "self_checked": return selfScore === undefined || maxPoints === undefined ? null : selfScore >= maxPoints;
    case "needs_revision": return false;
    case "approved": return attempt.isCorrect && (attempt.reviewScore === undefined || maxPoints === undefined || attempt.reviewScore >= maxPoints);
    default: return attempt.isCorrect;
  }
}
