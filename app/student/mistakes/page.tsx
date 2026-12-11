import { getSessionUser } from "@/lib/auth";
import { getMistakesForStudent } from "@/lib/queries";
import StudentShell from "@/components/StudentShell";
import Mascot from "@/components/Mascot";
import MistakeList from "@/components/MistakeList";
import { getMistakePractice } from "@/lib/practice";
import { MISTAKE_PRACTICE_SIZE } from "@/lib/practice";
import { pluralRu } from "@/lib/pluralize";

export default async function MistakesPage() {
  const user = (await getSessionUser())!;
  const [mistakes, practice] = await Promise.all([getMistakesForStudent(user.id, true), getMistakePractice(user)]);
  const practiceable = practice.items.length;

  return (
    <StudentShell active="mistakes" title="Мои ошибки">
      <div className="px-4 py-6 lg:px-8">
        <div className="mx-auto max-w-2xl">
          <h1 className="sr-only lg:not-sr-only font-display text-2xl font-black text-ink">Мои ошибки</h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            Задачи, где хотя бы раз ответил неверно — удобно вернуться и закрепить.
          </p>

          {/* Главное действие: перерешать ошибки подряд, не выходя в уроки
              (раньше ссылки вели в урок, где задачи из ДЗ или пробника могло не быть). */}
          {practiceable > 0 && (
            <a
              href="/student/mistakes/practice"
              className="mt-5 flex items-center gap-3 rounded-[20px] bg-pine-dark p-4 text-white transition hover:brightness-110"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-xl" aria-hidden>
                💪
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[16px] font-black">Работа над ошибками</span>
                <span className="block text-[13px] font-semibold text-white/80">
                  Перерешай подряд {Math.min(practiceable, MISTAKE_PRACTICE_SIZE)}{" "}
                  {pluralRu(Math.min(practiceable, MISTAKE_PRACTICE_SIZE), ["задачу", "задачи", "задач"])} с ошибкой и закрой их
                </span>
              </span>
              <span aria-hidden className="text-xl font-black">→</span>
            </a>
          )}

          {mistakes.length === 0 && (
            <div className="card mt-6 p-8 text-center">
              <Mascot mood="happy" size={72} float={false} className="mx-auto" />
              <p className="mt-3 font-display text-lg font-black text-ink">Ошибок пока нет!</p>
            </div>
          )}
          <MistakeList items={mistakes.map((m) => ({
            id: m.problem.id, text: m.problem.text, skillTitle: m.skillTitle,
            chapterTitle: m.chapterTitle, revision: m.revision, resolved: m.resolved,
          }))} />
        </div>
      </div>
    </StudentShell>
  );
}
