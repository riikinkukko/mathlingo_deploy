import { getMistakesForStudent } from "@/lib/queries";
import { changeMistakeVisibility, parseMistakeChange } from "@/lib/mistake-dismissals";
import { fail, json, mobileProblem, readJson, requireStudent } from "@/lib/mobile/api";

export const dynamic = "force-dynamic";

/** «Мои ошибки»: задачи, где ученик ошибался, — их можно перерешать прямо отсюда. */
export async function GET(req: Request) {
  const user = await requireStudent(req);
  if (user instanceof Response) return user;
  const supportsReview = new URL(req.url).searchParams.get("format") === "2027";
  const mistakes = (await getMistakesForStudent(user.id, true)).filter((m) =>
    supportsReview || (m.problem.skillId && m.problem.answerType !== "DETAILED"),
  );
  return json({
    items: mistakes.map((m) => ({
      problem: mobileProblem(m.problem),
      skillId: m.problem.skillId ?? null,
      skillTitle: m.skillTitle,
      chapterTitle: m.chapterTitle,
      wrongAttempts: m.wrongAttempts,
      lastWrongAnswer: m.lastWrongAnswer,
      resolved: m.resolved,
      revision: m.revision,
    })),
  });
}

export async function POST(req: Request) {
  const user = await requireStudent(req);
  if (user instanceof Response) return user;
  const change = parseMistakeChange(await readJson(req, 2_000));
  if (!change) return fail("Некорректное действие");
  return await changeMistakeVisibility(user.id, change) ? json({ ok: true }) : fail("Список ошибок изменился", 409);
}
