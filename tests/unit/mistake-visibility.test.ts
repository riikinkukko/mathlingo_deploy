import assert from "node:assert/strict";
import { after, test } from "node:test";
import { attempt, cleanup, makeUser, mskDay, problems } from "../helpers";
import { getMistakesForStudent } from "../../lib/queries";
import { getMistakePractice } from "../../lib/practice";
import { changeMistakeVisibility } from "../../lib/mistake-dismissals";
import { mistakeVerdict } from "../../lib/mistake-status";
import type { Attempt } from "../../lib/types";

after(cleanup);

test("скрытие, отмена, очистка и новая ошибка не меняют историю решений", async () => {
  const student = await makeUser({ plan: "pro" });
  const [problem] = await problems(1);
  await attempt(student.id, problem.id, false, mskDay(-4));
  const visible = () => getMistakesForStudent(student.id, true);
  const [active] = await visible();
  const item = { problemId: problem.id, revision: active.revision };
  assert.equal(active.resolved, false);
  assert.equal(await changeMistakeVisibility(student.id, { action: "hide", item }), true);
  assert.deepEqual(await visible(), []);
  assert.equal((await getMistakesForStudent(student.id)).length, 1);
  assert.equal(await changeMistakeVisibility(student.id, { action: "undo", item }), true);
  assert.equal((await getMistakePractice(student, problem.id)).items[0]?.problem.id, problem.id);

  await attempt(student.id, problem.id, true, mskDay(-3));
  assert.equal((await visible())[0]?.resolved, true);
  assert.equal(await changeMistakeVisibility(student.id, { action: "hide", item }), false);
  await changeMistakeVisibility(student.id, { action: "clear" });
  assert.deepEqual(await visible(), []);
  await attempt(student.id, problem.id, false, mskDay(-2));
  const [returned] = await visible();
  assert.equal(returned.resolved, false);
  assert.equal(returned.wrongAttempts, 2);
});

test("развёрнутое решение закрывает ошибку только после положительной проверки", () => {
  const base: Attempt = { id: "a", problemId: "p", studentId: "s", answer: "решение", source: "mock", createdAt: "", isCorrect: true };
  assert.equal(mistakeVerdict({ ...base, reviewStatus: "pending" }, 3), null);
  assert.equal(mistakeVerdict({ ...base, reviewStatus: "needs_revision" }, 3), false);
  assert.equal(mistakeVerdict({ ...base, reviewStatus: "approved", reviewScore: 2 }, 3), false);
  assert.equal(mistakeVerdict({ ...base, reviewStatus: "approved", reviewScore: 3 }, 3), true);
  assert.equal(mistakeVerdict({ ...base, reviewStatus: "self_checked" }, 3), null);
});
