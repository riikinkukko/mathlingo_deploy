"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { deleteLessonAction, deleteLessonSeriesFromAction } from "@/app/actions-schedule";
import { lessonTimeRange } from "@/lib/lesson-time";
import RescheduleDialog from "./RescheduleDialog";

/**
 * Меню действий с занятием: «Перенести…» и удаление. Удаление — с
 * подтверждением (с одного нажатия легко промахнуться на телефоне); для
 * занятия из еженедельной серии — выбор: только это или это и все следующие.
 */
export default function LessonDeleteControl({
  lessonId,
  seriesId,
  from,
  wholeGroup = false,
  reschedule,
}: {
  lessonId: string;
  seriesId: string | null;
  from: "student" | "schedule" | "group" | "home";
  /** групповое занятие в общем списке: действие для всех учеников группы */
  wholeGroup?: boolean;
  /** есть — в меню появляется «Перенести…» (только у запланированных занятий) */
  reschedule?: { startsAt: string; durationMin: number; title?: string };
}) {
  const [open, setOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const layer = dialog.current;
    const menu = panel.current;
    const button = trigger.current;
    if (!open || !layer || !menu || !button) return;

    // Верхний слой браузера не обрезается прокруткой карточки или списка.
    const viewport = window.visualViewport;
    const place = () => {
      const x = viewport?.offsetLeft ?? 0;
      const y = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? document.documentElement.clientWidth;
      const height = viewport?.height ?? window.innerHeight;
      Object.assign(layer.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });

      // На телефоне панель прижата к низу через flex. На десктопе
      // привязываем её к кнопке и при нехватке места открываем вверх.
      if (!layer.open || getComputedStyle(menu).position !== "absolute") return;
      const rect = button.getBoundingClientRect();
      const below = rect.bottom - y + 6;
      const above = rect.top - y - 6 - menu.offsetHeight;
      const top = below + menu.offsetHeight <= height - 8 ? below : above;
      menu.style.top = `${Math.max(8, Math.min(top, height - menu.offsetHeight - 8))}px`;
      menu.style.left = `${Math.max(8, Math.min(rect.right - x, width - 8) - menu.offsetWidth)}px`;
    };

    place();
    layer.showModal();
    place();
    const observer = new ResizeObserver(place);
    observer.observe(menu);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
      layer.close();
      button.focus({ preventScroll: true });
    };
  }, [open]);

  const hidden = (
    <>
      <input type="hidden" name="lessonId" value={lessonId} />
      <input type="hidden" name="from" value={from} />
      {wholeGroup && <input type="hidden" name="wholeGroup" value="1" />}
    </>
  );

  return (
    <div className="relative justify-self-end">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-label={reschedule ? "Действия с занятием" : "Удалить занятие"}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-10 w-10 items-center justify-center rounded-pill text-[15px] font-bold transition lg:h-8 lg:w-8 ${
          reschedule ? "text-ink-soft hover:bg-line-soft" : "text-coral hover:bg-coral-light"
        }`}
      >
        {reschedule ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
        ) : (
          "✕"
        )}
      </button>
      {open && (
        <dialog
          ref={dialog}
          aria-label="Действия с занятием"
          onCancel={(e) => { e.preventDefault(); setOpen(false); }}
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
          className="fixed inset-auto m-0 h-dvh max-h-none w-full max-w-none items-end justify-center overflow-hidden bg-transparent p-0 pt-[max(8px,var(--app-sat))] text-ink open:flex backdrop:bg-ink/40 lg:pt-0 lg:backdrop:bg-transparent"
        >
          <div ref={panel} className="max-h-full w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[28px] border border-line bg-white p-3 pb-[max(12px,var(--app-sab))] shadow-soft lg:absolute lg:max-h-[calc(100%-16px)] lg:w-64 lg:max-w-[calc(100%-16px)] lg:rounded-xl lg:p-1.5">
            {reschedule && (
              <p className="truncate border-b border-line-soft px-3 py-3 text-sm font-extrabold text-ink-soft lg:hidden">
                {reschedule.title && `${reschedule.title} · `}{lessonTimeRange(reschedule.startsAt, reschedule.durationMin)}
              </p>
            )}
            {reschedule && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setMoving(true);
                }}
                className="min-h-12 w-full rounded-lg px-3 py-2.5 text-left text-sm font-bold text-ink hover:bg-paper lg:min-h-0"
              >
                Перенести…
              </button>
            )}
            <form action={deleteLessonAction}>
              {hidden}
              <button
                type="submit"
                className="min-h-12 w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-coral-text hover:bg-coral-light lg:min-h-0"
              >
                {seriesId ? "Удалить только это" : wholeGroup ? "Удалить занятие группы" : "Удалить занятие"}
              </button>
            </form>
            {seriesId && (
              <form action={deleteLessonSeriesFromAction}>
                {hidden}
                <button
                  type="submit"
                  className="min-h-12 w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-coral-text hover:bg-coral-light lg:min-h-0"
                >
                  Удалить это и все следующие
                </button>
              </form>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-12 w-full rounded-lg bg-line-soft px-3 py-1.5 text-sm font-bold text-ink-soft hover:text-ink lg:min-h-0 lg:bg-transparent lg:text-left lg:text-xs"
            >
              Отмена
            </button>
          </div>
        </dialog>
      )}
      {moving && reschedule && (
        <RescheduleDialog
          lessonId={lessonId}
          startsAt={reschedule.startsAt}
          durationMin={reschedule.durationMin}
          seriesId={seriesId}
          wholeGroup={wholeGroup}
          title={reschedule.title}
          onClose={() => setMoving(false)}
        />
      )}
    </div>
  );
}
