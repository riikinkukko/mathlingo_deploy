"use client";

import { useState } from "react";
import { PublicProblem } from "@/lib/types";
import ProblemCard from "./ProblemCard";
import ComboBadge from "./ComboBadge";
import CompletionCelebration from "./CompletionCelebration";

export default function ReviewFlow({
  items: incoming,
  backHref = "/student",
  mode = "review",
  title,
}: {
  items: { problem: PublicProblem; skillTitle: string; box: number }[];
  /** review — интервальное повторение; mistakes — работа над ошибками;
   * practice — тренировка по номеру ЕГЭ (lib/practice.ts). Отличаются только
   * текстами: отправка ответа везде через source="review". */
  mode?: "review" | "mistakes" | "practice";
  /** Заголовок вместо «Повторение» (например, «Задание №7»). */
  title?: string;
  /** Куда ведёт стрелка "←" — см. app/student/review/page.tsx: повторение
   * может смешивать задачи из разных тем, поэтому это либо тема, с
   * дашборда которой ученик открыл повторение, либо общий дашборд. */
  backHref?: string;
}) {
  // Server Action обновляет очередь репетитора и может повторно отрисовать страницу.
  // Новая случайная выборка не должна подменять условие в открытой тренировке.
  const [sessionItems] = useState(incoming);
  const items = mode === "practice" ? sessionItems : incoming;
  const [index, setIndex] = useState(0);
  const [solvedIds, setSolvedIds] = useState<Set<string>>(new Set());
  const [sent, setSent] = useState(new Set<string>());
  const [combo, setCombo] = useState(0);
  const [showCelebration, setShowCelebration] = useState(false);

  function handleSolved(problemId: string) {
    setSolvedIds((prev) => {
      const next = new Set(prev).add(problemId);
      if (next.size === items.length) {
        setTimeout(() => setShowCelebration(true), 500);
      }
      return next;
    });
    setCombo((c) => c + 1);
  }

  const current = items[index];
  const solved = solvedIds.has(current.problem.id);
  const pending = sent.has(current.problem.id);
  const stepPct = Math.round(((index + 1) / items.length) * 100);

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="mb-4 flex items-center gap-3">
        <a
          href={backHref}
          aria-label="Назад"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink-soft transition hover:border-pine hover:text-pine"
        >
          ←
        </a>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[17px] font-black text-ink">
            {title ?? (mode === "mistakes" ? "Работа над ошибками" : mode === "practice" ? "Тренировка" : "Повторение")}
          </h1>
          <p className="text-[12px] font-bold text-ink-soft">
            Задача {index + 1} из {items.length} · решено {solvedIds.size}/{items.length}
            {sent.size > 0 && ` · на проверке ${sent.size}`}
          </p>
        </div>
      </div>
      <div className="mb-4 h-1.5 w-full overflow-hidden rounded-pill bg-grid">
        <div className="h-full rounded-pill bg-violet transition-all" style={{ width: `${stepPct}%` }} />
      </div>

      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center">
          {items.map((it, i) => {
            const st = solvedIds.has(it.problem.id);
            return (
              <button
                key={it.problem.id}
                onClick={() => setIndex(i)}
                className="group flex h-9 min-w-[24px] items-center justify-center px-[7px]"
                aria-label={`Задача ${i + 1}`}
                aria-current={i === index ? "step" : undefined}
              >
                <span
                  className={`block h-2.5 rounded-pill transition-all ${
                    i === index ? "w-7 bg-teal" : st ? "w-2.5 bg-teal/50" : "w-2.5 bg-line group-hover:bg-teal/30"
                  }`}
                />
              </button>
            );
          })}
        </div>
        <ComboBadge combo={combo} />
      </div>

      <p className="mb-4 text-[11px] font-bold text-ink-soft">
        Из навыка «{current.skillTitle}»
        {mode === "review"
          ? ` · встречалась тебе ${current.box > 1 ? "уже несколько раз" : "недавно"}`
          : mode === "mistakes"
            ? " · здесь была ошибка — попробуй ещё раз"
            : ""}
      </p>

      <ProblemCard
        key={current.problem.id}
        problem={current.problem}
        status={pending ? "pending" : solved ? "solved" : "unsolved"}
        allowHints
        source="review"
        onSolved={() => {
          if (mode !== "mistakes" || current.problem.answerType !== "DETAILED") handleSolved(current.problem.id);
        }}
        onSubmitted={() => setSent((prev) => new Set(prev).add(current.problem.id))}
        onWrong={() => setCombo(0)}
      />

      <div className="mt-4 flex gap-2">
        <button
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={index === 0}
          className="btn-secondary flex-1 disabled:opacity-30"
        >
          ← Назад
        </button>
        <button
          onClick={() => index === items.length - 1 ? window.location.assign(backHref) : setIndex(index + 1)}
          disabled={index === items.length - 1 && !pending}
          className="btn-secondary flex-1 disabled:opacity-30"
        >
          {pending && index === items.length - 1 ? "Вернуться" : pending || solved ? "Далее →" : "Пропустить →"}
        </button>
      </div>

      {showCelebration && (
        <CompletionCelebration
          subtopicTitle={
            mode === "mistakes" ? "Ошибки исправлены" : mode === "practice" ? "Тренировка пройдена" : "Повторение пройдено"
          }
          xpEarned={solvedIds.size * 10}
          nextHref={backHref}
          nextLabel={mode === "review" ? "К пути обучения" : "Вернуться"}
          eyebrow={mode === "mistakes" ? "Ошибка — это точка роста 💪" : mode === "practice" ? "Ещё на шаг ближе к экзамену 🎯" : "Память укрепляется 🧠"}
        />
      )}
    </div>
  );
}
