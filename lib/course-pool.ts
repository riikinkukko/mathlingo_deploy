import { and, eq, inArray, sql } from "drizzle-orm";
import { COURSE_POINTS, COURSE_REVISION, EXAM_TASK_COUNT, PART1_LAST } from "./course";
import { db } from "./db/client";
import { problems as p, attempts as a } from "./db/schema";

export function courseFilter(training = false) {
  return and(
    sql`${p.skillId} is not null and ${p.egeTaskNumber} between 1 and ${EXAM_TASK_COUNT}`,
    sql`${p.course}->>'revision' = ${COURSE_REVISION}`,
    training
      ? sql`${p.course}->>'category' = 'training' and ${p.course}->>'review' <> 'review'`
      : sql`${p.course}->>'category' = 'exam' and ${p.course}->>'review' = 'verified'
        and ((${p.egeTaskNumber} <= ${PART1_LAST} and ${p.answerType} = 'NUMBER')
          or (${p.egeTaskNumber} > ${PART1_LAST} and ${p.answerType} = 'DETAILED'))`,
  );
}

export async function coursePool(studentId: string, n?: number, training = false) {
  const rows = await db
    .select({ id: p.id, n: p.egeTaskNumber, course: p.course, type: p.answerType })
    .from(p)
    .where(and(courseFilter(training), n === undefined ? undefined : eq(p.egeTaskNumber, n)))
    .orderBy(p.id);
  if (!rows.length) return [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const attempts = await db
    .select({ id: a.problemId, status: a.reviewStatus, score: a.reviewScore, revision: a.courseRevision })
    .from(a)
    .where(and(eq(a.studentId, studentId), eq(a.isCorrect, true), inArray(a.problemId, [...byId.keys()])));
  const solved = new Set<string>();
  for (const attempt of attempts) {
    const row = byId.get(attempt.id)!;
    if (attempt.revision !== COURSE_REVISION && (!training || row.course!.review === "corrected")) continue;
    if (
      !training &&
      row.type === "DETAILED" &&
      (attempt.status !== "approved" || (attempt.score != null && attempt.score !== COURSE_POINTS[row.n! - 1]))
    )
      continue;
    solved.add(row.course!.family);
  }
  const seen = new Set<string>();
  return rows.flatMap((row) => {
    const { family, model } = row.course!;
    if (seen.has(family)) return [];
    seen.add(family);
    return [{ id: row.id, n: row.n!, model, solved: solved.has(family) }];
  });
}

// Для №16–19 редакция подтвердила только вводные модели. Снимаем ограничение
// после отдельной проверки разнообразия задач, а не при росте размера банка.
const introductoryNumbers = new Set([16, 17, 18, 19]);

export function examStatus(n: number, total: number, solved: number, models: number) {
  if (!total) return "soon";
  if (!solved) return "todo";
  if (introductoryNumbers.has(n)) return solved === total ? "intro" : "progress";
  return models >= 2 && solved >= Math.min(5, total) ? "mastered" : "progress";
}

export async function getExamMapForStudent(studentId: string) {
  const rows = await coursePool(studentId);
  return COURSE_POINTS.map((_, i) => {
    const group = rows.filter((r) => r.n === i + 1);
    const done = group.filter((r) => r.solved);
    const models = new Set(done.map((r) => r.model)).size;
    const status = examStatus(i + 1, group.length, done.length, models);
    return { n: i + 1, total: group.length, solved: done.length, models, status } as const;
  });
}
