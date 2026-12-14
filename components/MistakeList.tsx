"use client";
import MathText from "@/components/MathText";

import { useState, useTransition } from "react";
import { changeMistakeAction } from "@/app/actions-mistakes";
import { IconCheck, IconClose } from "./icons";

export type MistakeListItem = { id: string; text: string; skillTitle: string; chapterTitle: string; revision: string; resolved: boolean };

export default function MistakeList({ items }: { items: MistakeListItem[] }) {
  const [undo, setUndo] = useState<{ problemId: string; revision: string } | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  function change(action: "hide" | "undo" | "clear", item?: { problemId: string; revision: string }) {
    start(async () => {
      setError("");
      try {
        if (!await changeMistakeAction({ action, item })) {
          setError("Список изменился. Обнови страницу.");
          return;
        }
        setUndo(action === "hide" ? item ?? null : null);
      } catch {
        setError("Не удалось обновить список. Попробуй ещё раз.");
      }
    });
  }
  return (
    <>
      {undo && <p className="card mt-4 flex items-center justify-between p-3" role="status">
        Ошибка убрана из списка
        <button type="button" className="btn-secondary" disabled={pending} onClick={() => change("undo", undo)}>Отменить</button>
      </p>}
      {error && <p role="alert" className="mt-4 text-sm text-coral">{error}</p>}
      {[false, true].map((resolved) => {
        const list = items.filter((m) => m.resolved === resolved);
        if (!list.length) return null;
        return (
          <section key={String(resolved)} className="mt-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className={resolved ? "text-sm font-black text-pine" : "text-sm font-black text-coral"}>
                {resolved ? "Исправленные" : "Активные"} ({list.length})
              </h2>
              {resolved && <button type="button" className="btn-secondary" disabled={pending} onClick={() => {
                if (window.confirm("Очистить все исправленные ошибки? История решений сохранится.")) change("clear");
              }}>Очистить</button>}
            </div>
            <div className="space-y-2">
              {list.map((m) => (
                <div key={m.id} className={`card flex flex-wrap items-center gap-3 p-3.5 ${resolved ? "" : "border-2 border-coral-light"}`}>
                  {resolved ? <IconCheck className="h-4 w-4 text-pine" /> : <IconClose className="h-4 w-4 text-coral" />}
                  <div className="min-w-[10rem] flex-1">
                    <MathText className="text-ink">{m.text}</MathText>
                    <p className="text-[11px] text-ink-soft">{m.chapterTitle} · {m.skillTitle}</p>
                  </div>
                  {!resolved && <a className="text-sm font-bold text-pine" href={`/student/mistakes/practice?problem=${encodeURIComponent(m.id)}`}>Перерешать</a>}
                  <button type="button" className="text-sm text-ink-soft" disabled={pending}
                    onClick={() => change("hide", { problemId: m.id, revision: m.revision })}>Убрать</button>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
