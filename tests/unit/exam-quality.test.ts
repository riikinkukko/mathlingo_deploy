import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assembleExam2027, EXAM_2027, type ReviewedExamProblem } from "../../lib/exam-quality";
import { isPart1, maxPrimaryFor } from "../../lib/mock-exam";

const handout = readFileSync("docs/exam-quality/reference-01.md", "utf8");
const key = readFileSync("docs/exam-quality/reference-01-key.md", "utf8");
const slots = EXAM_2027.slots.map(({ n }) => n);
const reference: ReviewedExamProblem[] = [];

for (const [, number, id, answer] of key.matchAll(/^\| (\d+) \| (EQV1-01-\d+) \| ([^|]+?) \|/gm)) {
  const slot = Number(number);
  reference.push({ id, slot, answerType: "NUMBER", correctAnswer: answer, level: EXAM_2027.slots[slot - 1].level });
}
for (const section of key.split(/^## №/m).slice(1)) {
  const [, number, id, points, solution] = /^(\d+) · (EQV1-01-\d+) · (\d+) балла?\s+([\s\S]+)$/.exec(section)!;
  const slot = Number(number);
  const format = EXAM_2027.slots[slot - 1];
  assert.equal(Number(points), format.points, id);
  reference.push({ id, slot, answerType: "DETAILED", correctAnswer: solution, level: format.level });
}

test("авторский комплект и ключ покрывают 19 номеров и 32 балла", () => {
  const conditions = Array.from(handout.matchAll(/^\*\*(\d+)\.\*\*/gm), ([, n]) => Number(n));
  assert.deepEqual(conditions, slots);
  assert.deepEqual(EXAM_2027.slots.map(({ points }) => points), [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 3, 2, 2, 3, 4, 4]);
  assert.equal(EXAM_2027.minutes, 235);
  assert.equal(EXAM_2027.slots.filter(({ level }) => level === "Б").length, 7);
  assert.equal(EXAM_2027.slots.filter(({ level }) => level === "П").length, 10);
  assert.equal(EXAM_2027.slots.filter(({ level }) => level === "В").length, 2);
  assert.deepEqual(assembleExam2027(reference, 1), {
    items: slots.map((n) => ({ n, problemId: `EQV1-01-${String(n).padStart(2, "0")}` })),
    maxPrimary: 32,
  });
  assert.equal(assembleExam2027(reference, 1, false).maxPrimary, 12);
  assert.deepEqual(assembleExam2027(reference.slice(0, 12), 1, false).items.map(({ n }) => n), slots.slice(0, 12));
});

test("сборка требует заполнения всех нужных номеров", () => {
  const missing = reference.filter(({ slot }) => slot !== 12 && slot !== 16);
  assert.throws(() => assembleExam2027(missing, 1), /номеров: 12, 16/);
  assert.throws(() => assembleExam2027(missing, 1, false), /номеров: 12$/);
});

test("сборка отклоняет несовместимую разметку и ответы", () => {
  for (const patch of [
    { slot: 20 },
    { slot: 1.5 },
    { level: "В" } as const,
  ]) {
    assert.throws(() => assembleExam2027([{ ...reference[0], ...patch }], 1), /номер или уровень/);
  }
  assert.throws(() => assembleExam2027([{ ...reference[0], correctAnswer: "1/3" }], 1), /формат ответа/);
  assert.throws(() => assembleExam2027([{ ...reference[12], answerType: "NUMBER" }], 1), /формат ответа/);
  assert.throws(() => assembleExam2027([{ ...reference[12], correctAnswer: " " }], 1), /формат ответа/);
  assert.throws(() => assembleExam2027([...reference, reference[0]], 1), /повторный идентификатор/);
  assert.throws(() => assembleExam2027(reference, 1.5), /положительным целым/);
});

test("порядок банка не влияет на отбор, варианты меняются до исчерпания пула", () => {
  const bank = [...reference, { ...reference[0], id: "another-01" }];
  const first = assembleExam2027(bank, 1);
  assert.deepEqual(assembleExam2027([...bank].reverse(), 1), first);
  assert.notEqual(assembleExam2027(bank, 2).items[0].problemId, first.items[0].problemId);
  assert.deepEqual(assembleExam2027(bank, 3), first);
});

test("правила старых попыток по-прежнему читают №13 как краткий, а №20 как развёрнутый", () => {
  assert.equal(isPart1(13), true);
  assert.equal(isPart1(20), false);
  assert.equal(maxPrimaryFor([...slots, 20]), 33);
});
