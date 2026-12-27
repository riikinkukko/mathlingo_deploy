import { courseNumber } from "@/lib/course";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { toPublicProblem } from "@/lib/queries";
import { getNumberPractice } from "@/lib/practice";
import ReviewFlow from "@/components/ReviewFlow";
import StudentShell from "@/components/StudentShell";
import Mascot from "@/components/Mascot";

/** «Тренировка по номеру ЕГЭ» — открывается с карты экзамена (lib/practice.ts). */
export default async function NumberPracticePage(props: { searchParams: Promise<{mode?:string}>; params: Promise<{ n: string }> }) {
  const { n: raw } = await props.params;
  const n = courseNumber(raw);
  if (!n) notFound();
  const user = (await getSessionUser())!;
  const training = (await props.searchParams).mode === "training";
  const toggle = <a className="block my-3 text-center font-bold text-pine" href={training ? "?" : "?mode=training"}>
    {training ? "К экзаменационным заданиям" : "К учебным упражнениям"}
  </a>;
  const { items, total, locked } = await getNumberPractice(user, n, training);

  if (items.length === 0) {
    const reason =
      total === 0
        ? "Пока нет задач в этом режиме."
        : locked > 0
          ? "Задачи этого номера открываются в Pro."
          : "Задач для тренировки пока нет.";
    return (
      <StudentShell active="profile" title={`Задание №${n}`} back={{ href: "/student/profile", label: "Назад" }}>
        <div className="px-4 py-10 lg:px-8">
          <div className="card mx-auto max-w-md p-6 text-center">
            <Mascot mood="thinking" size={72} float={false} className="mx-auto" />
            <p className="mt-3 font-display text-lg font-black text-ink">Задание №{n}</p>
            <p className="mt-1 text-sm text-ink-soft">{reason}</p>{toggle}
            {locked > 0 && total > 0 && (
              <a href="/student/upgrade" className="btn-primary mt-4 inline-block !text-sm">
                Подробнее о Pro
              </a>
            )}
          </div>
        </div>
      </StudentShell>
    );
  }

  return (
    <div className="min-h-screen bg-paper px-4 pb-16 pt-[max(1rem,var(--app-sat))]">
      {toggle}
      <ReviewFlow
        key={`${n}-${training}`}
        mode="practice"
        title={`${training ? "Упражнения" : "Экзамен"} · №${n}`}
        backHref="/student/profile"
        items={items.map((it) => ({ problem: toPublicProblem(it.problem), skillTitle: it.skillTitle, box: 1 }))}
      />
    </div>
  );
}
