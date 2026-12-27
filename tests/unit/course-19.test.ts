import { after, test } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { reviewAttemptAction } from "../../app/actions";
import { GET as practice } from "../../app/api/m/practice/route";
import { POST as answer } from "../../app/api/m/attempts/route";
import { createSessionToken, runAsUser } from "../../lib/auth";
import { performSubmitAttempt } from "../../lib/actions-core";
import { COURSE_POINTS, COURSE_REVISION, courseNumber } from "../../lib/course";
import {
  getExamMapForStudent,
  getPendingReviewsForTeacher,
  getProblem,
  homeworkStatus,
  getHomeworkById,
  toPublicProblem,
} from "../../lib/queries";
import { getNumberPractice } from "../../lib/practice";
import { db } from "../../lib/db/client";
import { problems, attempts } from "../../lib/db/schema";
import { criteriaFor } from "../../lib/ege-criteria";
import { maxPointsForTask } from "../../lib/ege-points";
import { EGE_TASKS, EGE_TOPICS } from "../../lib/seo/ege-content";
import { getSampleProblem, pointsFor } from "../../lib/seo/ege-data";
import { registry } from "../../scripts/content/course-19";
import { runCourse } from "../../scripts/migrate-course-19";
import { cleanup, makeHomework, makeUser } from "../helpers";

after(cleanup);

test("Карта, практика и публичные примеры согласованы по всем 19 позициям", async () => {
  const u = await makeUser({ plan: "pro" });
  const map = await getExamMapForStudent(u.id);
  assert.equal(map.length, 19);
  assert.equal(EGE_TASKS.length, 19);
  assert.equal(
    EGE_TASKS.reduce((a, t) => a + pointsFor(t.n), 0),
    32,
  );
  assert.ok(EGE_TOPICS.every((t) => t.egeNumbers.every((n) => n > 0 && n <= 19)));
  for (const { n, total, solved } of map) {
    assert.equal(EGE_TASKS[n - 1].slug, "zadanie-" + n);
    assert.equal(total, 2);
    assert.equal(solved, 0);
    const { items } = await getNumberPractice(u, n);
    assert.equal(items.length, total);
    const sample = await getSampleProblem(n);
    assert.ok(items.some((i) => i.problem.id === sample?.id));
    assert.equal(new Set(items.map((i) => i.problem.course?.model)).size, 2);
    for (const { problem: p } of items) {
      assert.equal(p.answerType, n <= 12 ? "NUMBER" : "DETAILED");
      assert.equal(p.course?.review, "verified");
      if (n > 12) {
        assert.equal(maxPointsForTask(n, p.id), COURSE_POINTS[n - 1]);
        assert.equal(criteriaFor(n, p.id)?.[0].points, COURSE_POINTS[n - 1]);
      }
    }
  }
  for (const n of ["20", "1e1", "13.0", "-1", "0", "01", ""]) assert.equal(courseNumber(n), null);
  assert.equal((await getNumberPractice(u, 20)).total, 0);
  const free = await makeUser({ plan: "free" });
  assert.equal((await getNumberPractice(free, 16)).locked, 2);
  const pool = (await getNumberPractice(u, 5, true)).items;
  assert.ok(pool.length && pool.every((i) => i.problem.course?.category === "training"));
  assert.equal(new Set(pool.map((i) => i.problem.course?.family)).size, pool.length);
  const available = new Set(
    Object.values(registry)
      .filter(([, n, state]) => n === 19 && state !== "review" && state !== "prep")
      .map(([, , , family]) => family),
  );
  assert.equal((await getNumberPractice(u, 19, true)).total, available.size);
  assert.equal(Object.values(registry).filter(([, , state]) => state === "review").length, 134);
});

test("Мобильная практика → решение → проверка в вебе → карта, без зачёта ожидающих и частичных", async () => {
  const teacher = await makeUser({ role: "TEACHER" });
  const u = await makeUser({ teacherId: teacher.id });
  const token = await createSessionToken(u.id, u.role);
  const headers = { authorization: "Bearer " + token };
  const get = (n: number) => practice(new Request("http://test.local/api/m/practice?n=" + n, { headers }));
  assert.equal((await get(20)).status, 400);
  const payload = await (await get(14)).json();
  assert.equal(payload.items.length, 2);
  for (const [i, { problem: p }] of payload.items.entries()) {
    assert.equal(p.correctAnswer, undefined);
    assert.equal(p.explanation, undefined);
    assert.equal(p.check, null);
    assert.equal(p.answerType, "DETAILED");
    const result = await answer(
      new Request("http://test.local/api/m/attempts", {
        method: "POST",
        headers,
        body: JSON.stringify({ problemId: p.id, answer: "Ход решения", source: "review" }),
      }),
    );
    assert.equal((await result.json()).kind, "pending");
    assert.equal((await getExamMapForStudent(u.id))[13].solved, 0);
    const [review] = await getPendingReviewsForTeacher(teacher.id);
    assert.equal(review.problem.id, p.id);
    await workAsyncStorage.run({ route: "/teacher/reviews", incrementalCache: {} } as never, () =>
      runAsUser(teacher, () => reviewAttemptAction(review.attemptId, "approved", "", undefined, i ? 3 : 2)),
    );
  }
  const row = (await getExamMapForStudent(u.id))[13];
  assert.deepEqual(row, { n: 14, total: 2, solved: 1, models: 1, status: "progress" });
  assert.equal((await (await get(14)).json()).solved, 1);
});

test("Реестр и исправления, идемпотентность, отказы при конфликте и подмене плана", async () => {
  assert.equal(Object.keys(registry).length, 1189);
  assert.equal(Object.values(registry).filter(([a, b]) => a !== b).length, 976);
  assert.notEqual(registry.p_327[3], registry.p_328[3]);
  assert.equal((await getProblem("p_193"))?.correctAnswer, "0.375");
  assert.equal((await getProblem("p_183"))?.correctAnswer, "0.043");
  await db.transaction(async (tx) => {
    await tx.execute(sql.raw("CREATE TEMP TABLE problems ON COMMIT DROP AS SELECT * FROM public.problems"));
    await tx.execute(sql.raw("CREATE TEMP TABLE skills ON COMMIT DROP AS SELECT * FROM public.skills"));
    await tx.execute(sql.raw("CREATE TEMP TABLE subtopics ON COMMIT DROP AS SELECT * FROM public.subtopics"));
    await tx.execute(sql.raw("CREATE TEMP TABLE attempts ON COMMIT DROP AS SELECT * FROM public.attempts"));
    const plan = await runCourse(tx);
    assert.deepEqual([plan.changes, plan.conflicts, plan.lessons, plan.insert], [[], [], [], []]);
    await assert.rejects(runCourse(tx, "0".repeat(64)));
    await tx
      .update(problems)
      .set({ course: null, previousCourse: null, text: "Ручная редакция" })
      .where(eq(problems.id, "p_183"));
    const conflict = await runCourse(tx);
    assert.ok(conflict.conflicts.includes("p_183"));
    await assert.rejects(runCourse(tx, conflict.checksum));
  });
});

test("Старое и новое ДЗ используют свои ключи, ответы не переносятся между редакциями", async () => {
  const u = await makeUser({ plan: "pro" });
  const row = (await db.select().from(problems).where(eq(problems.id, "p_183")))[0];
  const id = "test-edition-" + u.id;
  const { text, explanation, hints, keyFormula, egeTaskNumber } = row;
  await db
    .insert(problems)
    .values({
      ...row,
      id,
      previousCourse: {
        text,
        explanation,
        hints,
        keyFormula,
        egeTaskNumber,
        until: "2021-01-01T00:00:00Z",
        correctAnswer: "0.042",
      },
    });
  try {
    const hw = async (year: number) =>
      (await getHomeworkById(
        await makeHomework({
          studentId: u.id,
          problemIds: [id],
          createdAt: new Date(year, 0, 1),
        }),
      ))!;
    const old = await hw(2020),
      current = await hw(2022);
    assert.equal((await getProblem(id, old.createdAt))?.correctAnswer, "0.042");
    assert.ok(!JSON.stringify(toPublicProblem((await getProblem(id))!)).includes("0.042"));
    const submit = (answer: string, homeworkId: string) =>
      performSubmitAttempt(u, id, answer, "assignment", null, { homeworkId });
    await submit("0,042", old.id);
    assert.equal((await homeworkStatus(old, u.id)).done, 1);
    assert.equal((await homeworkStatus(current, u.id)).done, 0);
    await submit("0,043", current.id);
    assert.equal((await homeworkStatus(current, u.id)).done, 1);
    const history = await db.select().from(attempts).where(eq(attempts.problemId, id));
    assert.deepEqual(new Set(history.map((a) => a.courseRevision)), new Set([null, COURSE_REVISION]));
  } finally {
    await db.delete(problems).where(eq(problems.id, id));
  }
});
