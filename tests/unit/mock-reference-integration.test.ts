import assert from "node:assert/strict";
import { after, test } from "node:test";
import { execFileSync } from "node:child_process";
import { eq } from "drizzle-orm";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { POST as start, GET as list } from "../../app/api/m/mocks/route";
import { GET as read, PATCH as save } from "../../app/api/m/mocks/[id]/route";
import { POST as submit } from "../../app/api/m/mocks/[id]/finish/route";
import { POST as photo } from "../../app/api/m/mocks/[id]/photo/route";
import { POST as selfScore } from "../../app/api/m/mocks/[id]/self-score/route";
import { reviewAttemptAction } from "../../app/actions";
import { createSessionToken, runAsUser } from "../../lib/auth";
import { db } from "../../lib/db/client";
import * as schema from "../../lib/db/schema";
import { maxPointsForTask } from "../../lib/ege-points";
import { mockItemMax } from "../../lib/mock-attempt-format";
import { getMockAttempt, getMockProblems, startMock, finishMock, saveMockProgress } from "../../lib/mock-queries";
import { buildPools, buildVariant } from "../../lib/mock-exam";
import { referenceItems } from "../../lib/mock-reference";
import { getPendingReviewsForTeacher } from "../../lib/queries";
import { cleanup, makeUser } from "../helpers";

after(cleanup);

async function request(user: Awaited<ReturnType<typeof makeUser>>, path: string, method = "GET", data?: object) {
  const token = await createSessionToken(user.id, user.role);
  return new Request(`http://test.local/api/m/mocks${path}`, {
    method, headers: { authorization: `Bearer ${token}` }, body: data && JSON.stringify(data),
  });
}

test("данные пилота совпадают с проверенным вариантом и ключом", () => {
  execFileSync(process.execPath, ["--import", "tsx", "scripts/build-exam-reference.ts", "--check"]);
  for (const item of referenceItems(true)) {
    assert.equal(maxPointsForTask(item.n, item.problemId), mockItemMax(item), item.problemId);
  }
});

test("мобильный API: новая работа, бланк, сохранённый ключ и частичный балл", async () => {
  const user = await makeUser();
  const available = await (await list(await request(user, "?format=2027"))).json();
  assert.equal(available.referenceVariant, 1);
  assert.match(available.referenceModes[0].hint, /19 заданий/);
  const started = await start(await request(user, "?format=2027", "POST", { variant: 1, mode: "full" }));
  assert.equal(started.status, 200);
  const { id } = await started.json();
  const context = { params: Promise.resolve({ id }) };
  assert.equal((await read(await request(user, `/${id}`), context)).status, 409);

  const running = await (await read(await request(user, `/${id}?format=2027`), context)).json();
  assert.equal(running.items.length, 19);
  assert.equal(running.items.filter((item: { short: boolean }) => item.short).length, 12);
  assert.equal(running.items[12].short, false);
  assert.equal(running.items[12].maxPoints, 2);
  assert.equal(Date.parse(running.deadlineAt) - Date.parse(running.startedAt), 235 * 60_000);
  assert.ok(!JSON.stringify(running.items).includes("correctAnswer"));
  assert.ok(!JSON.stringify(running.items).includes("criteria"));

  const first = running.items[0].problem.id;
  const second = running.items[1].problem.id;
  const detailed = running.items[12].problem.id;
  const long = "Обоснование решения на нескольких строках\nОтбор корней";
  assert.equal((await save(await request(user, `/${id}`, "PATCH", {
    answers: { [first]: "15/2", [second]: "020.00", [detailed]: long },
  }), context)).status, 200);
  assert.equal((await photo(await request(user, `/${id}/photo`, "POST", { problemId: first, image: null }), context)).status, 400);
  assert.equal((await photo(await request(user, `/${id}/photo`, "POST", { problemId: detailed, image: null }), context)).status, 200);
  assert.equal((await getMockAttempt(id, user.id))?.answers[detailed], long);

  await db.update(schema.problems).set({ correctAnswer: "999" }).where(eq(schema.problems.id, second));
  try {
    assert.equal((await submit(await request(user, `/${id}/finish`, "POST"), context)).status, 200);
  } finally {
    await db.update(schema.problems).set({ correctAnswer: "20" }).where(eq(schema.problems.id, second));
  }
  assert.equal((await selfScore(await request(user, `/${id}/self-score`, "POST", { problemId: detailed, score: 3 }), context)).status, 400);
  assert.equal((await selfScore(await request(user, `/${id}/self-score`, "POST", { problemId: detailed, score: 1 }), context)).status, 200);
  const result = await (await read(await request(user, `/${id}?format=2027`), context)).json();
  assert.equal(result.maxPrimary, 32);
  assert.equal(result.primaryScore, 2);
  assert.equal(result.part1[0].correct, false);
  assert.equal(result.part1[1].correct, true);
  assert.equal(result.part2[0].textAnswer, long);
  assert.deepEqual(result.part2[0].criteria.map((criterion: { points: number }) => criterion.points), [2, 1, 0]);

  const partial = await startMock(user, 1, "part1");
  assert.ok("id" in partial);
  assert.equal((await getMockAttempt(partial.id, user.id))?.items.length, 12);
});

test("история: существующий №13 остаётся кратким, параллельный старт открывает одну попытку", async () => {
  const user = await makeUser();
  const legacy = { id: `legacy_${user.id}` };
  const bank = await db.select().from(schema.problems);
  await db.insert(schema.mockAttempts).values({
    id: legacy.id, studentId: user.id, variant: 1, mode: "free",
    items: buildVariant(buildPools(bank), 1),
  });
  const existing = (await getMockAttempt(legacy.id, user.id))!;
  const n13 = existing.items.find((item) => item.n === 13)!;
  const n20 = existing.items.find((item) => item.n === 20)!;
  const key = (await getMockProblems(existing)).get(n13.problemId)!.correctAnswer;
  assert.deepEqual(await startMock(user, 1, "full"), { activeId: legacy.id });
  const context = { params: Promise.resolve({ id: legacy.id }) };
  assert.equal((await submit(await request(user, `/${legacy.id}/finish`, "POST", {
    answers: { [n13.problemId]: key, [n20.problemId]: "Решение старого задания №20" },
  }), context)).status, 200);
  const saved = await (await read(await request(user, `/${legacy.id}`), context)).json();
  assert.equal(saved.maxPrimary, 33);
  assert.equal(saved.part1.at(-1).n, 13);
  assert.equal(saved.part1.at(-1).correct, true);
  assert.equal(saved.part2.at(-1).n, 20);
  assert.equal(saved.part2.at(-1).max, 4);
  assert.deepEqual((await getMockAttempt(legacy.id, user.id))?.items, existing.items);

  const concurrent = await Promise.all([startMock(user, 1, "full"), startMock(user, 1, "free")]);
  const [created] = concurrent.filter((entry) => "id" in entry);
  assert.equal(concurrent.filter((entry) => "id" in entry).length, 1);
  assert.ok(concurrent.some((entry) => "activeId" in entry && entry.activeId === created.id));
});

test("все варианты создают полный формат, повтор не перезаписывает историю", async () => {
  const teacher = await makeUser({ role: "TEACHER" });
  const user = await makeUser({ teacherId: teacher.id });
  for (let variant = 1; variant <= 20; variant++) {
    const start = await startMock(user, variant, "full");
    assert.ok("id" in start);
    const attempt = (await getMockAttempt(start.id, user.id))!;
    assert.deepEqual(attempt.items.map((item) => item.n), Array.from({ length: 19 }, (_, i) => i + 1));
    assert.equal(new Set(attempt.items.map((item) => item.problemId)).size, 19);
    assert.deepEqual(attempt.items.map((item) => item.reference?.problem.answerType),
      [...Array<string>(12).fill("NUMBER"), ...Array<string>(7).fill("DETAILED")]);
    assert.equal(attempt.items.reduce((sum, item) => sum + mockItemMax(item), 0), 32);
    assert.equal(attempt.deadlineAt!.getTime() - attempt.startedAt.getTime(), 235 * 60_000);
    assert.deepEqual(attempt.answers, {});
    if (variant === 2) {
      assert.ok(attempt.items.some((item) => !item.problemId.startsWith("EQV1-01-")));
      const [a, b] = attempt.items;
      await Promise.all([
        saveMockProgress(user, attempt.id, { answers: { [a.problemId]: "1" } }),
        saveMockProgress(user, attempt.id, { answers: { [b.problemId]: "2" } }),
      ]);
      assert.deepEqual((await getMockAttempt(attempt.id, user.id))?.answers, { [a.problemId]: "1", [b.problemId]: "2" });
    }
    await finishMock(user, start.id);
  }
  const restart = await startMock(user, 2, "full");
  assert.ok("id" in restart);
  const resumed = await startMock(user, 2, "full");
  assert.deepEqual(resumed, { activeId: restart.id });
  const available = await (await list(await request(user, "?format=2027"))).json();
  assert.equal(available.variants[1].tries, 2);
  assert.equal(available.history.length, 20);
  assert.deepEqual((await getMockAttempt(restart.id, user.id))?.answers, {});
});

test("репетитор получает критерии нового №14, может поставить 3 балла, итог пересчитывается", async () => {
  const teacher = await makeUser({ role: "TEACHER" });
  const student = await makeUser({ teacherId: teacher.id });
  const started = await startMock(student, 1, "full");
  assert.ok("id" in started);
  const context = { params: Promise.resolve({ id: started.id }) };
  assert.equal((await submit(await request(student, `/${started.id}/finish`, "POST", {
    answers: { "EQV1-01-14": "Геометрическое доказательство" },
  }), context)).status, 200);
  const [review] = await getPendingReviewsForTeacher(teacher.id);
  assert.equal(review.problem.egeTaskNumber, 14);
  assert.equal(maxPointsForTask(14, review.problem.id), 3);
  assert.deepEqual(review.mockCriteria?.map((row) => row.points), [3, 2, 1, 0]);
  const result = await workAsyncStorage.run({ route: "/teacher/reviews", incrementalCache: {} } as never,
    () => runAsUser(teacher, () => reviewAttemptAction(review.attemptId, "approved", "", undefined, 3)));
  assert.ok("success" in result, JSON.stringify(result));
  assert.equal((await getMockAttempt(started.id, student.id))?.primaryScore, 3);
});
