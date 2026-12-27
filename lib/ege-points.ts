import { COURSE_POINTS, PART1_LAST } from "./course";
import { referenceMaxPoints } from "./mock-reference-id";

export const LEGACY_MAX_POINTS: Readonly<Record<number, number>> = {
  14: 2,
  15: 3,
  16: 2,
  17: 2,
  18: 3,
  19: 4,
  20: 4,
};

export const EGE_2027_MAX_POINTS: Readonly<Record<number, number>> =
  Object.fromEntries(COURSE_POINTS.map((v,i)=>[i+1,v]).slice(PART1_LAST));

export const DEFAULT_MAX_POINTS = 2;

/** Максимум баллов за задание с этим номером ЕГЭ-2027. */
export function maxPointsForTask(egeTaskNumber: number | null | undefined, problemId?: string, legacy = false): number {
  return referenceMaxPoints(problemId)
    ?? (egeTaskNumber == null ? DEFAULT_MAX_POINTS : (legacy ? LEGACY_MAX_POINTS : EGE_2027_MAX_POINTS)[egeTaskNumber] ?? DEFAULT_MAX_POINTS);
}

/**
 * Проверяет баллы с клиента. null/undefined — баллы не ставили (так можно).
 * Возвращает { ok, score } или { ok: false } для мусора и выхода за 0..max.
 */
export function parseReviewScore(raw: unknown, max: number): { ok: true; score: number | null } | { ok: false } {
  if (raw === null || raw === undefined || raw === "") return { ok: true, score: null };
  const n = typeof raw === "number" ? raw : typeof raw === "string" && /^\d+$/.test(raw.trim()) ? Number(raw) : NaN;
  if (!Number.isInteger(n) || n < 0 || n > max) return { ok: false };
  return { ok: true, score: n };
}

export type ReviewDecision = "approved" | "needs_revision";

/**
 * Какое решение предлагать по баллам. Полный балл — всегда «одобрено»
 * (на доработку его не отправить); 0 или частичный — по умолчанию «доработать»:
 * на экзамене это неполное решение. Без баллов — подсказки нет.
 */
export function defaultDecisionForScore(score: number | null, max: number): ReviewDecision | null {
  if (score === null) return null;
  return score >= max ? "approved" : "needs_revision";
}

/** Окончательное решение: полный балл принудительно превращается в «одобрено». */
export function resolveDecision(decision: ReviewDecision, score: number | null, max: number): ReviewDecision {
  return score !== null && score >= max ? "approved" : decision;
}

/** «2 из 3 баллов» — для ученика, родителя и карточки репетитора. */
export function scoreLabel(score: number, max: number): string {
  return `${score} из ${max} ${max === 1 ? "балла" : "баллов"}`;
}
