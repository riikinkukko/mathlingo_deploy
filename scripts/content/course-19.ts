import { createHash } from "node:crypto";
import type { DB, Problem, Skill } from "../../lib/types";
import { COURSE_REVISION, type Course } from "../../lib/course";
import data from "./course-19-registry.json";
import { examples } from "./course-19-examples";

// ID → номер после seed, новая позиция, статус ревизии, семейство, отпечаток исходника.
type Entry = [number | null, number | null, Course["review"], string, string];
export const registry = data as unknown as Record<string, Entry>;
export function digest(value: unknown) {
  return createHash("sha256")
    .update(
      JSON.stringify(value, (_, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(
              Object.keys(v)
                .sort()
                .map((k) => [k, v[k]]),
            )
          : v,
      ),
    )
    .digest("hex");
}

type Content = Pick<Problem, "id" | "text" | "explanation" | "hints" | "correctAnswer">;
export function revised(p: Content) {
  const [, n, review, family] = registry[p.id];
  const course: Course = {
    revision: COURSE_REVISION,
    model: family,
    family,
    source: "registry",
    review,
    category: review === "prep" ? "prep" : "training",
  };
  let { text, explanation, hints, correctAnswer } = p;
  switch (p.id) {
    case "p_180":
      hints = hints.map((h) => h.replace("«меньше 790»", "«не больше 790»"));
      explanation = "P(масса ≤ 790) = 1−0,93 = 0,07. P(790 < масса < 810) = 0,96−0,07 = 0,89.";
      break;
    case "p_183":
      correctAnswer = "0.043";
      explanation = "P = 0,35·0,03 + 0,65·0,05 = 0,0105 + 0,0325 = 0,043.";
      break;
    case "p_186":
    case "p_187":
      text = text
        .replace("он может выстрелить", "он обязательно стреляет")
        .replace("Найдите вероятность", "Результаты стрельбы по разным мишеням независимы. Найдите вероятность");
      break;
    case "p_189":
      text =
        "В каждом из независимых испытаний датчик срабатывает с вероятностью 0,2. Найдите наименьшее число испытаний N, при котором вероятность хотя бы одного срабатывания больше 0,5.";
      hints = ["Вероятность отсутствия срабатываний равна 0,8^N.", hints[1]];
      break;
    case "p_191":
      explanation =
        "Не зелёных фломастеров 17 из 25. Вероятность выбрать хотя бы один зелёный равна 1 − (17/25)·(16/24) = 41/75 ≈ 0,55.";
      break;
    case "p_193":
      text = text.replace("Оля берёт", "Оля наугад берёт") + " Ответ округлите до тысячных.";
      correctAnswer = "0.375";
      hints = ["Рассмотрите перенос 0, 1 или 2 белых кубиков. Обратно нужно перенести столько же белых."];
      explanation =
        "Возможны 25·24/2 = 300 первых пар и 27·26/2 = 351 вторых. При переносе 0 белых подходят 105·66 = 6930 пар выборов, при одном белом 150·16·11 = 26400, при двух белых 45·136 = 6120. Вероятность равна (6930+26400+6120)/105300 = 263/702 ≈ 0,375.";
      break;
    case "p_397":
      text = text
        .replace("расстояние от точки x=0", "координата на оси Ox")
        .replace("её скорость", "проекцию её скорости на ось Ox");
      hints = ["Проекция скорости равна производной координаты."];
      break;
  }
  return { course, egeTaskNumber: n, text, explanation, hints, correctAnswer };
}

export const chapters: Record<string, [string, string]> = {
  d17_ch: ["Задание 17: прикладная оптимизация", "Прикладная оптимизация"],
  rv6_ch: ["Задание 6: случайные величины", "Случайные величины"],
};

export function lesson(s: Skill) {
  let title = s.title;
  const theoryCards = s.theoryCards.map((c) => ({ ...c }));
  if (s.id === "sk_67") {
    theoryCards[1].body =
      "Если функция дифференцируема во внутренней точке экстремума, её производная там равна нулю. Обратное неверно. У x³ в нуле производная равна нулю без экстремума, а у |x| в нуле есть минимум без производной.";
    theoryCards[2].body =
      "На графике функции ищите переход от возрастания к убыванию или обратно. На графике производной проверяйте смену знака. Для непрерывной функции переход с плюса на минус даёт максимум, с минуса на плюс — минимум. Учитывайте и точки, где производная не существует.";
  }
  if (s.id === "prm_nails")
    theoryCards[2].body =
      "Для f(x) = Ax²+Bx+C сначала проверьте A ≠ 0. При A = 0 отдельно разберите линейное или постоянное уравнение. Для двух различных корней правее m нужны D > 0, −B/(2A) > m и A·f(m) > 0. Для двух корней левее m измените знак сравнения вершины с m. При D = 0 корень один, кратный.";
  if (s.id === "sk_35" && !theoryCards.some((c) => c.title === "Формула полной вероятности"))
    theoryCards.push({
      title: "Формула полной вероятности",
      body: "Разбейте все исходы на непересекающиеся случаи. Для каждого умножьте вероятность случая на условную вероятность события и сложите произведения. Например, если по двум линиям идёт 40% и 60% потока, а доли дефектов равны 1% и 3%, получаем 0,4·0,01 + 0,6·0,03 = 0,022.",
    });
  if (s.id === "d17_sk_1") {
    title = "Оптимизация от формулы до ответа";
    theoryCards[0].body =
      "В прикладной задаче дана формула. Выберите переменную, определите допустимые значения, исследуйте производную и сравните значения функции в критических точках и на включённых концах промежутка.";
  }
  return { title, theoryCards };
}

export function prepareCourse(built: DB) {
  for (const p of built.problems) {
    if (!Object.hasOwn(registry, p.id)) throw new Error("Нет записи в реестре " + p.id);
    const change = revised(p);
    Object.assign(p, change, { egeTaskNumber: change.egeTaskNumber ?? undefined });
  }
  for (const s of built.skills) Object.assign(s, lesson(s));
  for (const c of built.subtopics) if (chapters[c.id]) c.title = chapters[c.id][1];
  built.problems.push(...examples);
}
