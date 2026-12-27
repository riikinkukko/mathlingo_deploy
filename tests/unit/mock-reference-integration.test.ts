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

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newMockItems, parseCatalog, publishedMockNumbers } from "../../lib/mock-variants";
import { toPublicProblem } from "../../lib/queries";
import { mockRunnerPayload } from "../../lib/mobile/mock-payload";

// Public CI exercises the same parser without storing any private tasks or keys.
if (!process.env.MOCK_CATALOG_PATH) {
  const dir = mkdtempSync(join(tmpdir(), "mock-tests-"));
  const file = join(dir, "catalog.json");
  const variants = Array.from({ length: 20 }, (_, i) => {
    const id = "EQV2-" + String(i + 1).padStart(2, "0");
    const problems = referenceItems(true).map(({ n, reference }) => {
      const points = reference!.maxPoints;
      const parts = n === 19 ? "а) x б) y в) z" : [13, 14, 17].includes(n) ? "а) x б) y" : "";
      const curve = n === 11 || (n === 8 && i !== 3 && i !== 7);
      return {
        id: id + "-" + String(n).padStart(2, "0"), n, level: "П", points,
        answerType: n <= 12 ? "NUMBER" : "DETAILED", text: id + "/" + n + " " + parts,
        correctAnswer: String(n + 50), explanation: "test explanation", editorial: { family: id },
        criteria: Array.from({ length: points + 1 }, (_, points) => ({ points, text: "test " + points })),
        diagram: curve ? { kind: "examPlot", range: [-1, 1, -1, 1], marks: [], curves: [
          { label: "y=x", points: [[-1,-1],[1,1]] },
        ] } : undefined,
      };
    });
    return { id, variant: i+1, revision: i === 5 ? "2" : "1", maxPrimary: 32, minutes: 235, problems };
  });
  writeFileSync(file, JSON.stringify({ format: 2027, shortThrough: 12, variantSet: "EQV2", variants }));
  process.env.MOCK_CATALOG_PATH = file;
  after(() => rmSync(dir, { recursive: true, force: true }));
}

const source = readFileSync(process.env.MOCK_CATALOG_PATH, "utf8");
const count = JSON.parse(source).variants.length as number;

test("EQV2: полные редакции, уникальные условия, семейства и графики", () => {
  assert.deepEqual(publishedMockNumbers(), Array.from({ length: count }, (_, i) => i + 1));
  const all = [...parseCatalog(source).values()].flat();
  assert.equal(new Set(all.map(i => i.reference?.problem.text)).size, count * 19);
  for (const [size, plots] of [[5, 9], [10, 18], [15, 28], [20, 38]]) {
    if (size > count) continue;
    const prior = JSON.parse(source);
    prior.variants = prior.variants.slice(0, size);
    const items = [...parseCatalog(JSON.stringify(prior)).values()].flat();
    assert.deepEqual(items, all.slice(0, size * 19));
    assert.equal(items.filter(i => i.reference?.problem.diagram).length, plots);
    assert.equal(items.filter(i => i.reference?.problem.answerType === "DETAILED").length, size * 7);
    prior.variants.pop();
    assert.throws(() => parseCatalog(JSON.stringify(prior)));
  }
  for (const i of all) {
    assert.equal(maxPointsForTask(i.n, i.problemId), mockItemMax(i));
    assert.deepEqual(i.reference!.criteria.map(c => c.points), Array.from({length: mockItemMax(i)+1}, (_,j) => mockItemMax(i)-j));
    assert.doesNotMatch(JSON.stringify(toPublicProblem(i.reference!.problem)), /correctAnswer|explanation|criteria|editorial/);
  }
  for (const field of ["id", "text", "editorial"]) {
    const { variants } = JSON.parse(source);
    variants[1].problems[0][field] = variants[0].problems[0][field];
    assert.throws(() => parseCatalog(JSON.stringify({ ...JSON.parse(source), variants })));
  }
  const doc = JSON.parse(source);
  doc.variants[0].problems.pop();
  assert.throws(() => parseCatalog(JSON.stringify(doc)));
  const conflict = JSON.parse(source);
  conflict.variants.push({ ...conflict.variants[0], revision: "2" });
  assert.throws(() => parseCatalog(JSON.stringify(conflict)));
  for (const n of [6, 9]) {
    const bad = JSON.parse(source);
    bad.variants[n - 1].revision = n === 6 ? "1" : "2";
    assert.throws(() => parseCatalog(JSON.stringify(bad)));
  }
  const missing = JSON.parse(source);
  delete missing.variants[9].problems[10].diagram;
  assert.throws(() => parseCatalog(JSON.stringify(missing)));
  assert.equal(newMockItems(count, false)!.length, 12);
  assert.equal(new Set(all.map(it => it.problemId)).size, count * 19);
  const edited = newMockItems(1, true)!;
  edited[0].reference!.problem.text = "changed";
  assert.notEqual(newMockItems(1, true)![0].reference!.problem.text, "changed");
});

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
  const key = newMockItems(1, true)![1].reference!.problem.correctAnswer;
  const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const detailed = running.items[12].problem.id;
  const long = "Обоснование решения на нескольких строках\nОтбор корней";
  assert.equal((await save(await request(user, `/${id}`, "PATCH", {
    answers: { [first]: "15/2", [second]: "0" + key.replace(".", ","), [detailed]: long },
  }), context)).status, 200);
  assert.equal((await photo(await request(user, `/${id}/photo`, "POST", { problemId: first, image: null }), context)).status, 400);
  assert.equal((await photo(await request(user, `/${id}/photo`, "POST", { problemId: detailed, image: PNG }), context)).status, 200);
  assert.equal((await getMockAttempt(id, user.id))?.answers[detailed], long);

  await db.update(schema.problems).set({ correctAnswer: "999" }).where(eq(schema.problems.id, second));
  try {
    assert.equal((await submit(await request(user, `/${id}/finish`, "POST"), context)).status, 200);
  } finally {
    await db.update(schema.problems).set({ correctAnswer: key }).where(eq(schema.problems.id, second));
  }
  assert.equal((await selfScore(await request(user, `/${id}/self-score`, "POST", { problemId: detailed, score: 3 }), context)).status, 400);
  assert.equal((await selfScore(await request(user, `/${id}/self-score`, "POST", { problemId: detailed, score: 1 }), context)).status, 200);
  const result = await (await read(await request(user, `/${id}?format=2027`), context)).json();
  assert.equal(result.maxPrimary, 32);
  assert.equal(result.primaryScore, 2);
  assert.equal(result.part1[0].correct, false);
  assert.equal(result.part1[1].correct, true);
  assert.equal(result.part2[0].textAnswer, long);
  assert.ok(result.part2[0].hasImage);
  assert.deepEqual(result.part2[0].criteria.map((criterion: { points: number }) => criterion.points), [2, 1, 0]);

  const partial = await startMock(user, 1, "part1");
  assert.ok("id" in partial);
  assert.equal((await getMockAttempt(partial.id, user.id))?.items.length, 12);
});

test("история: существующий №13 остаётся кратким, параллельный старт открывает одну попытку", async () => {
  const user = await makeUser();
  const legacy = { id: `legacy_${user.id}` };
  // Исторический вариант был сформирован до перехода курса на 19 номеров.
  const {registry} = await import("../../scripts/content/course-19");
  const bank = (await db.select().from(schema.problems)).filter(p=>Object.hasOwn(registry,p.id))
    .map(p=>({...p,egeTaskNumber:registry[p.id][0]}));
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
  const variants = JSON.parse(source).variants;
  for (let variant = 1; variant <= count; variant++) {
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
    assert.deepEqual(attempt.items, newMockItems(variant, true));
    const payload = await mockRunnerPayload(attempt, user);
    for (const item of payload.items) {
      const original = variants[variant - 1].problems[item.n - 1];
      assert.equal(item.problem.id, variant === 6 ? original.id.replace("06-", "06-r2-") : original.id);
      assert.equal(attempt.items[item.n-1].reference!.problem.correctAnswer, original.correctAnswer);
      assert.equal(!!item.problem.diagramSvg, !!original.diagram);
      if (original.diagram) assert.match(item.problem.diagramSvg!, /<polyline/);
      assert.doesNotMatch(JSON.stringify(item), /correctAnswer|explanation|criteria|editorial/);
    }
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
  for (let n = count + 1; n <= 21; n++) assert.ok("error" in await startMock(user, n, "full"));
  const restart = await startMock(user, 2, "full");
  assert.ok("id" in restart);
  const resumed = await startMock(user, 2, "full");
  assert.deepEqual(resumed, { activeId: restart.id });
  const available = await (await list(await request(user, "?format=2027"))).json();
  assert.deepEqual(available.variants.map((v: { variant: number }) => v.variant), publishedMockNumbers());
  assert.equal(available.variants[1].tries, 2);
  assert.equal(available.history.length, count);
  assert.deepEqual((await getMockAttempt(restart.id, user.id))?.answers, {});
});

test("репетитор получает критерии нового №14, может поставить 3 балла, итог пересчитывается", async () => {
  const teacher = await makeUser({ role: "TEACHER" });
  const student = await makeUser({ teacherId: teacher.id });
  const started = await startMock(student, 1, "full");
  assert.ok("id" in started);
  const context = { params: Promise.resolve({ id: started.id }) };
  assert.equal((await submit(await request(student, `/${started.id}/finish`, "POST", {
    answers: { "EQV2-01-14": "Геометрическое доказательство" },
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

test("снятая с публикации редакция возобновляется и сдаётся по старому снимку", async () => {
  const student = await makeUser({ plan: "pro" });
  const items = referenceItems(true);
  const id = "archive_" + student.id;
  // The original EQV1 start registered these rows for the attempts FK.
  await db.insert(schema.problems).values(items.map(i => i.reference!.problem)).onConflictDoNothing();
  await db.insert(schema.mockAttempts).values({ id, studentId: student.id, variant: 6, mode: "free", items });
  assert.deepEqual(await startMock(student, 6, "full"), { activeId: id });
  await saveMockProgress(student, id, { answers: { [items[0].problemId]: items[0].reference!.problem.correctAnswer } });
  await finishMock(student, id);
  const saved = (await getMockAttempt(id, student.id))!;
  assert.equal(saved.primaryScore, 1);
  assert.deepEqual(saved.items, JSON.parse(JSON.stringify(items)));
  const next = await startMock(student, 6, "full");
  assert.ok("id" in next);
  const fresh = (await getMockAttempt(next.id, student.id))!;
  assert.equal(fresh.items[0].edition?.revision, "2");
  assert.equal(fresh.items[0].problemId, "EQV2-06-r2-01");
  assert.deepEqual((await getMockAttempt(id, student.id))?.items, saved.items);
});

test("EQV2: ошибка, скрытие, отмена, верная пересдача и очистка не удаляют историю", async () => {
  const { getMistakesForStudent } = await import("../../lib/queries");
  const { changeMistakeVisibility } = await import("../../lib/mistake-dismissals");
  const { getMistakePractice } = await import("../../lib/practice");
  const student = await makeUser({ plan: "pro" });
  const first = newMockItems(6, true)![0];
  const problemId = first.problemId;
  const key = first.reference!.problem.correctAnswer;
  const visible = () => getMistakesForStudent(student.id, true);
  async function run(answer: string) {
    const started = await startMock(student, 6, "full");
    assert.ok("id" in started);
    await saveMockProgress(student, started.id, { answers: { [problemId]: answer } });
    await finishMock(student, started.id);
    return started.id;
  }
  const id = await run(key === "1" ? "2" : "1");
  const [wrong] = await visible();
  assert.equal(wrong.problem.id, problemId);
  const item = { problemId, revision: wrong.revision };
  await changeMistakeVisibility(student.id, { action: "hide", item });
  assert.equal((await visible()).length, 0);
  await changeMistakeVisibility(student.id, { action: "undo", item });
  assert.equal((await getMistakePractice(student, problemId)).items[0]?.problem.id, problemId);
  const second = await run(key);
  assert.notEqual(id, second);
  assert.equal((await visible())[0].resolved, true);
  await changeMistakeVisibility(student.id, { action: "clear" });
  assert.equal((await visible()).length, 0);
  assert.equal((await getMockAttempt(id, student.id))!.primaryScore, 0);
  assert.equal((await getMockAttempt(second, student.id))!.primaryScore, 1);
});
