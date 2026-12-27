import { criteriaFor, type Criterion } from "./ege-criteria";
import {
  isBlankAnswer, isPart1, MAX_PRIMARY, maxPointsForSlot, MOCK_MODES, type MockMode,
} from "./mock-exam";
import { REFERENCE_EXAM_MAX } from "./mock-reference-id";
import type { Problem } from "./types";

export interface MockAttemptItem {
  n: number;
  problemId: string;
  edition?: { id: string; revision: string };
  reference?: { problem: Problem; maxPoints: number; criteria: Criterion[] };
}

export function isReferenceAttempt(items: readonly MockAttemptItem[]): boolean {
  return items.some((item) => item.reference !== undefined);
}

export function isShortMockItem(item: MockAttemptItem): boolean {
  return item.reference ? item.reference.problem.answerType === "NUMBER" : isPart1(item.n);
}

export function mockItemMax(item: MockAttemptItem): number {
  return item.reference?.maxPoints ?? maxPointsForSlot(item.n);
}

export function mockItemCriteria(item: MockAttemptItem): Criterion[] | null {
  return item.reference?.criteria ?? criteriaFor(item.n, undefined, true);
}

export function mockAttemptMax(items: readonly MockAttemptItem[]): number {
  return items.reduce((total, item) => total + mockItemMax(item), 0);
}

export function mockExamMax(items: readonly MockAttemptItem[]): number {
  return isReferenceAttempt(items) ? REFERENCE_EXAM_MAX : MAX_PRIMARY;
}

export function mockModeInfo(mode: MockMode, reference: boolean) {
  const info = MOCK_MODES[mode];
  if (!reference) return info;
  const hints: Record<MockMode, string> = {
    full: "19 заданий, 3 часа 55 минут. Ответы и разбор после сдачи.",
    part1: "Задания 1–12 с кратким ответом, 1 час 30 минут.",
    free: "19 заданий в своём темпе. Время на каждое задание всё равно посчитаем.",
  };
  return { ...info, hint: hints[mode] };
}

/** Формат бланка и точное равенство десятичных чисел без округления. */
export function referenceAnswersMatch(answer: string, key: string): boolean {
  if (!isBlankAnswer(answer) || !isBlankAnswer(key)) return false;
  const canonical = (raw: string) => {
    const [int, fraction = ""] = raw.trim().replace(",", ".").split(".");
    const whole = int.replace(/^-/, "").replace(/^0+(?=\d)/, "");
    const tail = fraction.replace(/0+$/, "");
    return (int.startsWith("-") && (whole !== "0" || tail) ? "-" : "") + whole + "." + tail;
  };
  return canonical(answer) === canonical(key);
}
