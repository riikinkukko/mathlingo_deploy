import { assembleExam2027, type ReviewedExamProblem } from "./exam-quality";
import type { MockAttemptItem } from "./mock-attempt-format";
import { REFERENCE_VARIANT } from "./mock-reference-id";
import source from "./mock-reference-01.json";
import type { Problem } from "./types";

export function referenceItems(part2: boolean): MockAttemptItem[] {
  const reviewed: ReviewedExamProblem[] = source.map((p) => ({
    id: p.id, slot: p.n, level: p.level as ReviewedExamProblem["level"],
    answerType: p.answerType, correctAnswer: p.correctAnswer,
  }));
  const { items } = assembleExam2027(reviewed, REFERENCE_VARIANT, part2);
  const problems = new Map(source.map((p) => [p.id, p]));
  return items.map((item) => {
    const row = problems.get(item.problemId)!;
    return {
      ...item,
      reference: {
        maxPoints: row.points,
        criteria: row.criteria,
        problem: {
          id: row.id,
          text: row.text,
          answerType: row.answerType as Problem["answerType"],
          correctAnswer: row.correctAnswer,
          explanation: row.explanation || row.correctAnswer,
          hints: [],
          difficulty: row.level === "Б" ? 1 : row.level === "П" ? 2 : 3,
          egeTaskNumber: row.n,
        },
      },
    };
  });
}
