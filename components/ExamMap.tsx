import { EXAM_TASK_COUNT as EXAM_TASKS } from "@/lib/course";
import type { getExamMapForStudent } from "@/lib/course-pool";

export default function ExamMap({
  rows,
  practice = true,
}: {
  rows: Awaited<ReturnType<typeof getExamMapForStudent>>;
  /** Клетки — ссылки на тренировку номера (у ученика); у родителя/репетитора — нет. */
  practice?: boolean;
}) {
  const byN = new Map(rows.map((r) => [r.n, r]));
  const cells = Array.from({ length: EXAM_TASKS }, (_, i) => {
    const n = i + 1;
    const r = byN.get(n);
    const status = r?.status ?? "soon";
    return { n, status, r };
  });
  const mastered = cells.filter((c) => c.status === "mastered").length;
  const cls = {
    mastered: "bg-pine-dark text-white",
    intro: "bg-amber-100 text-amber-900",
    progress: "bg-pine-mint text-pine-darker",
    todo: "bg-grid text-ink-soft",
    soon: "border-[1.5px] border-dashed border-line bg-white text-ink-soft/70",
  } as const;
  const label = { intro: "стартовый набор решён", mastered: "освоено", progress: "в процессе", todo: "не начато", soon: "скоро в приложении" } as const;

  return (
    <section className="rounded-[20px] border border-line-soft bg-white p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-[16px] font-black text-ink">Карта экзамена</h2>
        <span className="text-[12px] font-bold text-ink-soft">
          освоено {mastered} из {EXAM_TASKS}
        </span>
      </div>
      <ul className="mt-3 grid grid-cols-7 gap-1.5 sm:grid-cols-10">
        {cells.map((c) => {
          const tip = `№${c.n}: ${label[c.status]}${c.r ? ` · решено ${c.r.solved} из ${c.r.total}` : ""}`;
          const box = `flex h-9 items-center justify-center rounded-[10px] text-[13px] font-black ${cls[c.status]}`;
          return (
            <li key={c.n}>
              {/* Клетка ведёт в тренировку этого номера (app/student/practice/[n]). */}
              {c.status === "soon" || !practice ? (
                <span title={tip} aria-label={tip} className={box}>
                  {c.n}
                </span>
              ) : (
                <a
                  href={`/student/practice/${c.n}`}
                  title={`${tip} — нажми, чтобы потренироваться`}
                  aria-label={`${tip}. Тренировка`}
                  className={`${box} transition hover:ring-2 hover:ring-pine active:scale-95`}
                >
                  {c.n}
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[12px] font-semibold text-ink-soft">
        {practice && "Выбери номер для тренировки. "}По №16–19 пока есть только стартовые задачи. Их решений недостаточно для оценки освоения.
        Во второй части учитываются решения, зачтённые проверяющим.
      </p>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] font-bold text-ink-soft">
        {(["mastered", "intro", "progress", "todo", "soon"] as const).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`h-3 w-3 rounded-[4px] ${cls[k]}`} />
            {label[k]}
          </span>
        ))}
      </div>
    </section>
  );
}
