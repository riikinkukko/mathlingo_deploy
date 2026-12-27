import { after, test } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { reviewAttemptAction } from "../../app/actions";
import { performSubmitAttempt } from "../../lib/actions-core";
import { runAsUser } from "../../lib/auth";
import { examStatus, getExamMapForStudent } from "../../lib/course-pool";
import { db } from "../../lib/db/client";
import { attempts } from "../../lib/db/schema";
import { criteriaFor, LEGACY_CRITERIA } from "../../lib/ege-criteria";
import { teacherReviews } from "../../lib/mobile/teacher-data";
import { getPendingReviewsForTeacher } from "../../lib/queries";
import { toReviewItem } from "../../lib/review-item";
import { examples } from "../../scripts/content/course-19-examples";
import { cleanup, makeUser } from "../helpers";

after(cleanup);

function level(id: string, score: number) {
  const rows = criteriaFor(Number(id.split("_")[0]), "course19_" + id);
  const match = rows?.find((r) => r.points === score);
  assert.ok(match, id + " / " + score);
  return match.text;
}

test("№16 — неполная модель, полная без вычислений, оба обоснованных ответа", () => {
  for (const id of ["16_debt", "16_deposit"]) {
    assert.match(level(id, 0), /Одни ответы без модели не засчитываются/);
    assert.match(level(id, 1), /полная модель.*не завершено.*ошибка/);
    assert.match(level(id, 2), /обоснованы оба ответа/);
  }
  assert.match(level("16_debt", 0), /только n = 8/);
  assert.match(level("16_debt", 1), /0,12S\(n\+1\)\/2 = 0,54S.*0,12S\(n−1\)\/n = 84/);
  assert.match(level("16_deposit", 1), /q > 1.*\(400q\+160\)q = 660.*660−400−160/);
});

test("№19 — засчитываются только обоснованные пункты, полный в) весит два балла", () => {
  for (const id of ["19_sum", "19_residue"]) {
    assert.match(level(id, 0), /пример без доказательства оценки.*без примера.*не дают/);
    assert.match(level(id, 1), /только один из пунктов а\) или б\)/);
    assert.match(level(id, 2), /только в\).*оба пункта а\) и б\)/);
    assert.match(level(id, 3), /решён в\) и обоснован один из пунктов а\) или б\)/);
    assert.match(level(id, 4), /все три пункта.*доказанная оценка.*пример/);
  }
  assert.match(level("19_sum", 4), /Один проверенный набор/);
});

test("№13–15, 17–18 — отбор, независимость доказательства, ОДЗ и граничные значения", () => {
  assert.match(level("13_trig", 2), /правый конец −π\/2/);
  assert.match(level("13_trig", 1), /обоснован пункт а\).*потерян корень/);
  assert.match(level("13_substitution", 2), /только корень 3/);
  for (const id of ["14_angle", "14_distance", "17_secants", "17_trapezoid"]) {
    assert.match(level(id, 1), /недоказанный а\).*арифметическая ошибка/);
    assert.match(level(id, 2), /самостоятельно.*а\) доказан.*арифметическая ошибка/);
    assert.match(level(id, 3), /одной цепочке/);
  }
  for (const id of ["15_exp-fraction", "15_log-domain"]) {
    assert.match(level(id, 1), /границе/);
    assert.match(level(id, 0), /целый интервал.*ОДЗ/);
  }
  assert.match(level("18_roots", 2), /2\/3, 1, 2 и 7\/3/);
  assert.match(level("18_absolute", 3), /a ≥ 2/);
  assert.match(level("18_absolute", 1), /a = −1/);
});

test("№12 — ключом служит абсцисса минимума либо значение максимума", async () => {
  const u = await makeUser({ plan: "pro" });
  for (const [model, input, expected] of [["minimum", String(-Math.exp(4)), false], ["minimum", "4", true], ["segment", "4", true]] as const) {
    const id = "course19_12_" + model;
    await performSubmitAttempt(u, id, input, "review");
    const result = await getExamMapForStudent(u.id);
    assert.equal(result[11].solved, expected ? (model === "segment" ? 2 : 1) : 0);
  }
  assert.match(examples.find((p) => p.id === "course19_12_segment")!.explanation, /x = 0 и x = 3/);
});

test("Проверяющий видит одинаковые критерии в вебе и приложении, история и EQV2 изолированы", async () => {
  const teacher = await makeUser({ role: "TEACHER" });
  const u = await makeUser({ teacherId: teacher.id });
  for (const p of examples.filter((p) => p.answerType === "DETAILED")) {
    const result = await performSubmitAttempt(u, p.id, "Ход решения", "review");
    assert.equal(result.kind, "pending");
  }
  const mobile = (await teacherReviews(teacher)).items;
  const web = (await getPendingReviewsForTeacher(teacher.id)).map((r) => toReviewItem(r));
  assert.equal(web.length, 14);
  assert.equal(mobile.length, web.length);
  for (const r of web) {
    const { id, egeTaskNumber: n, legacyScale } = r.problem;
    assert.ok(n && !legacyScale);
    const item = mobile.find((m) => m.attemptId === r.attemptId)!;
    assert.deepEqual(item.criteria, r.mockCriteria ?? criteriaFor(n, id, legacyScale));
    assert.deepEqual(item.criteria?.map((row) => row.points), Array.from({ length: item.maxPoints! + 1 }, (_, i) => item.maxPoints! - i));
    assert.equal(criteriaFor(n, "EQV2-20-" + n), null);
    assert.equal(criteriaFor(n + 1, undefined, true), LEGACY_CRITERIA[n + 1]);
    if (n < 16) continue;
    await workAsyncStorage.run({ route: "/teacher/reviews", incrementalCache: {} } as never, () =>
      runAsUser(teacher, () => reviewAttemptAction(r.attemptId, "approved", "", undefined, item.maxPoints!)),
    );
  }
  const map = await getExamMapForStudent(u.id);
  for (const row of map.slice(15)) {
    assert.equal(row.solved, 2);
    assert.equal(row.status, "intro");
  }
  assert.equal(examStatus(12, 2, 2, 2), "mastered");
  assert.equal(examStatus(12, 2, 2, 1), "progress");
  assert.match(criteriaFor(20, undefined, true)![0].text, /четыре результата/);
});

test("Частичные баллы №16 и №19 сохраняются без зачёта полного решения", async () => {
  const teacher = await makeUser({ role: "TEACHER" });
  const u = await makeUser({ teacherId: teacher.id });
  for (const [id, score] of [["16_debt", 1], ["16_deposit", 0], ["19_sum", 2], ["19_residue", 3]] as const) {
    await performSubmitAttempt(u, "course19_" + id, "Неполное решение", "review");
    const [item] = await getPendingReviewsForTeacher(teacher.id);
    await workAsyncStorage.run({ route: "/teacher/reviews", incrementalCache: {} } as never, () =>
      runAsUser(teacher, () => reviewAttemptAction(item.attemptId, "approved", "", undefined, score)),
    );
    const [attempt] = await db.select().from(attempts).where(eq(attempts.id, item.attemptId));
    assert.equal(attempt.reviewScore, score);
  }
  assert.ok((await getExamMapForStudent(u.id)).every((row) => row.solved === 0));
});
