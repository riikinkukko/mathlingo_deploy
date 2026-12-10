import { buildVariant, EXAM_MINUTES, isBlankAnswer } from "./mock-exam";

// Утверждённая спецификация ФИПИ-2027, приложение 1.
// Номера здесь относятся к варианту, а не к полю problems.ege_task_number.
export const EXAM_2027 = {
  minutes: EXAM_MINUTES,
  shortThrough: 12,
  slots: [
    { n: 1, topic: "Планиметрия", level: "Б", points: 1 },
    { n: 2, topic: "Векторы", level: "Б", points: 1 },
    { n: 3, topic: "Стереометрия", level: "Б", points: 1 },
    { n: 4, topic: "Вероятность", level: "Б", points: 1 },
    { n: 5, topic: "Вероятность и комбинаторика", level: "П", points: 1 },
    { n: 6, topic: "Уравнения", level: "Б", points: 1 },
    { n: 7, topic: "Преобразования и вычисления", level: "Б", points: 1 },
    { n: 8, topic: "Функция и производная", level: "Б", points: 1 },
    { n: 9, topic: "Прикладная модель", level: "П", points: 1 },
    { n: 10, topic: "Текстовая задача", level: "П", points: 1 },
    { n: 11, topic: "Функции и графики", level: "П", points: 1 },
    { n: 12, topic: "Производная и исследование функции", level: "П", points: 1 },
    { n: 13, topic: "Уравнение", level: "П", points: 2 },
    { n: 14, topic: "Стереометрия", level: "П", points: 3 },
    { n: 15, topic: "Неравенство", level: "П", points: 2 },
    { n: 16, topic: "Прикладная задача, в том числе финансовая", level: "П", points: 2 },
    { n: 17, topic: "Планиметрия", level: "П", points: 3 },
    { n: 18, topic: "Параметр", level: "В", points: 4 },
    { n: 19, topic: "Числа и доказательство", level: "В", points: 4 },
  ],
} as const;

/** Номер, уровень и содержание задачи до включения сверяет редактор. */
export interface ReviewedExamProblem {
  id: string;
  slot: number;
  level: "Б" | "П" | "В";
  answerType: string;
  correctAnswer: string;
}

/**
 * Собирает локальный вариант из явно отобранного банка. При ошибке входных
 * данных или пропуске слота целиком отклоняет вариант.
 */
export function assembleExam2027(
  reviewed: readonly ReviewedExamProblem[],
  variant: number,
  part2 = true,
) {
  if (!Number.isSafeInteger(variant) || variant < 1) {
    throw new Error("Номер варианта должен быть положительным целым");
  }
  const slots = new Map<number, (typeof EXAM_2027.slots)[number]>(EXAM_2027.slots.map((slot) => [slot.n, slot]));
  const pools = new Map<number, string[]>();
  const ids = new Set<string>();

  for (const problem of reviewed) {
    const slot = slots.get(problem.slot);
    if (!problem.id.trim() || ids.has(problem.id)) {
      throw new Error(`Пустой или повторный идентификатор: ${problem.id}`);
    }
    if (!slot || problem.level !== slot.level) {
      throw new Error(`Неверный номер или уровень задания ${problem.id}`);
    }
    const short = slot.n <= EXAM_2027.shortThrough;
    const valid = short
      ? problem.answerType === "NUMBER" && isBlankAnswer(problem.correctAnswer)
      : problem.answerType === "DETAILED" && problem.correctAnswer.trim() !== "";
    if (!valid) throw new Error(`Неверный формат ответа задания ${problem.id}`);
    ids.add(problem.id);
    if (!part2 && !short) continue;
    const pool = pools.get(slot.n);
    if (pool) pool.push(problem.id);
    else pools.set(slot.n, [problem.id]);
  }

  const required = EXAM_2027.slots.filter((slot) => part2 || slot.n <= EXAM_2027.shortThrough);
  const missing = required.filter((slot) => !pools.has(slot.n)).map((slot) => slot.n);
  if (missing.length) throw new Error(`Нет проверенных задач для номеров: ${missing.join(", ")}`);
  for (const pool of pools.values()) pool.sort();

  return {
    items: buildVariant(pools, variant),
    maxPrimary: required.reduce((total, slot) => total + slot.points, 0),
  };
}
