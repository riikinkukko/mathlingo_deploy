import { config } from "dotenv";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "../lib/db/client";
import { attempts, problems, skills, subtopics } from "../lib/db/schema";
import { COURSE_REVISION } from "../lib/course";
import type { Skill } from "../lib/types";
import { chapters, digest, lesson, registry, revised } from "./content/course-19";
import { examples } from "./content/course-19-examples";
import lessons from "./content/course-19-lessons.json";
import type { SeedTransaction } from "./seed-reset";

export async function runCourse(tx: SeedTransaction, apply?: string) {
  if (apply) await tx.execute(sql.raw("LOCK TABLE problems, skills, subtopics, attempts IN SHARE ROW EXCLUSIVE MODE"));
  const rows = new Map((await tx.select().from(problems).orderBy(problems.id)).map((p) => [p.id, p]));
  const units = new Map((await tx.select().from(skills)).map((s) => [s.id, s]));
  const sections = new Map((await tx.select().from(subtopics)).map((s) => [s.id, s]));
  const conflicts: string[] = [],
    unknown: string[] = [],
    changes = [],
    inserts = [],
    theory = [],
    titles = [];
  for (const p of rows.values()) {
    if (!Object.hasOwn(registry, p.id) && !examples.some((e) => e.id === p.id)) unknown.push(p.id);
  }
  for (const [id, [old, to, review, , hash]] of Object.entries(registry)) {
    const p = rows.get(id);
    if (!p) {
      conflicts.push(id);
      continue;
    }
    if (p.course?.revision === COURSE_REVISION && p.egeTaskNumber === to && p.course.review === review) continue;
    const c = sections.get(units.get(p.skillId ?? "")?.subtopicId ?? "");
    const from = p.egeTaskNumber;
    const alternate = (id.startsWith("rv6_") && from === 7) || (id.startsWith("st15_") && from === 16);
    const signature = digest([
      p.skillId,
      c?.id,
      c?.topicId,
      p.answerType,
      p.tier,
      p.text,
      p.correctAnswer,
      p.hints,
      p.diagram,
      p.choices,
      p.keyFormula,
      p.explanation,
      p.difficulty,
      p.photoId,
    ]);
    if (p.course || p.previousCourse || signature !== hash || (from !== old && !alternate)) {
      conflicts.push(id);
      continue;
    }
    changes.push({ id, from, to, review, content: digest(revised(p)) });
  }
  for (const p of examples) {
    const row = rows.get(p.id);
    if (
      !units.has(p.skillId!) ||
      (row &&
        (row.course?.revision !== COURSE_REVISION ||
          Object.entries(p).some(([k, v]) => digest(v) !== digest(row[k as keyof typeof row]))))
    )
      conflicts.push(p.id);
    else if (!row) inserts.push(p);
  }
  for (const [id, hash] of Object.entries(lessons)) {
    const s = units.get(id);
    if (!s) {
      conflicts.push(id);
      continue;
    }
    const next = lesson(s as Skill);
    if (s.title === next.title && digest(s.theoryCards) === digest(next.theoryCards)) continue;
    if (digest([s.subtopicId, s.title, s.theoryCards]) !== hash) {
      conflicts.push(id);
      continue;
    }
    theory.push({ id, ...next });
  }
  for (const [id, [before, title]] of Object.entries(chapters)) {
    const c = sections.get(id);
    if (c?.title === title) continue;
    if (c?.title !== before) conflicts.push(id);
    else titles.push({ id, title });
  }
  const changed = changes.filter((c) => c.review === "corrected" || c.from !== c.to).map((c) => c.id);
  const affected = changed.length
    ? (await tx.select().from(attempts).where(inArray(attempts.problemId, changed)).orderBy(attempts.id)).map((a) => ({
        id: a.id,
        problemId: a.problemId,
        correct: a.isCorrect,
        status: a.reviewStatus,
        score: a.reviewScore,
        missed043: a.problemId === "p_183" && !a.isCorrect && Number(a.answer.trim().replace(",", ".")) === 0.043,
      }))
    : [];
  const plan = {
    changes,
    conflicts,
    unknown,
    affected,
    lessons: theory.map((s) => s.id),
    titles,
    insert: inserts.map((p) => p.id),
  };
  const checksum = digest([plan, theory, inserts]);
  if (apply) {
    if (apply !== checksum || conflicts.length)
      throw Error("План изменился или есть конфликты. Сформируйте отчёт заново.");
    const until = new Date().toISOString();
    for (const { id } of changes) {
      const p = rows.get(id)!;
      const { egeTaskNumber, text, correctAnswer, explanation, hints, keyFormula } = p;
      await tx
        .update(problems)
        .set({
          ...revised(p),
          previousCourse: {
            until,
            egeTaskNumber,
            text,
            correctAnswer,
            explanation,
            hints,
            keyFormula,
          },
        })
        .where(eq(problems.id, id));
    }
    for (const { id, ...next } of theory) await tx.update(skills).set(next).where(eq(skills.id, id));
    for (const { id, title } of titles) await tx.update(subtopics).set({ title }).where(eq(subtopics.id, id));
    for (const { diagram: _, ...p } of inserts) await tx.insert(problems).values(p);
  }
  return { ...plan, checksum, applied: !!apply };
}

if (require.main === module) {
  config({ path: ".env.local", quiet: true });
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== "--apply" || !/^[a-f0-9]{64}$/.test(args[1]))) {
    throw Error("Используйте без аргументов для отчёта или --apply <sha256> для записи.");
  }
  db.transaction((tx) => runCourse(tx, args[1]), {
    isolationLevel: "repeatable read",
    accessMode: args.length ? "read write" : "read only",
  })
    .then((plan) => {
      console.log(JSON.stringify(plan, null, 2));
      if (plan.conflicts.length) process.exitCode = 2;
    })
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(() => global.__pgPool?.end());
}
