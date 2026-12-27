import { COURSE_REVISION } from "./course";
import { questsJustCompleted } from "./daily-quests";
import { db } from "./db/client";
import { getPaidReviewPrice, isPaidReviewEnabled } from "./paid-review";
import { isYooKassaConfigured } from "./yookassa";
import * as schema from "./db/schema";
import { eq, and, sql } from "drizzle-orm";
import {
  getProblem,
  getSkill,
  getProblemsForSkill,
  pushNotification,
  spendEnergy,
  isEnergyRechargeBlocked,
  canStudentAccessProblem,
  updateSrsState,
  genId,
  getHomeworksForStudent,
  homeworkStatus,
  getAssignmentDeadline,
  getOrCreateAssignmentSession,
} from "./queries";
import { User } from "./types";
import { cleanImageDataUrl } from "./image-data";
import { notifyHomeworkIfFinished } from "./teacher-telegram";

/** Сбой уведомления репетитору не должен ломать отправку ответа. */
async function safeNotifyHomework(user: User, problemId: string, source: string) {
  if (source !== "assignment") return;
  try {
    await notifyHomeworkIfFinished(user, problemId);
  } catch (e) {
    console.error("[teacher-telegram] notifyHomeworkIfFinished:", e);
  }
}

/**
 * Сравнение ответа ученика с эталоном. Раньше это была наивная строковая
 * сверка после тривиальной нормализации — ломалась, как только на
 * математической клавиатуре (§ добавлена вместе с ответами вида "60°" —
 * см. components/MathKeyboard.tsx) ученик вставлял символ градуса: "60°"
 * не совпадало строкой с эталонным "60", хотя это тот же ответ. Проверено
 * напрямую в БД — ни одна текущая задача не использует °, √, π, ² как
 * значащий символ внутри correctAnswer (все это — не единицы измерения,
 * а часть самого числа лишь гипотетически, для будущего контента), поэтому
 * безопасно убирать именно ° везде. √/π/² НЕ трогаем — если их случайно
 * добавить к простому числу, это осмысленно другое значение, и пометить
 * как неверное — правильное поведение, не баг.
 */
function normalizeAnswerString(s: string): string {
  return s.trim().replace(/,/g, ".").replace(/\s+/g, "").replace(/°+$/g, "");
}

/** Простое вычисление вида "a/b" (дробь) или обычного числа — резервный
 * путь, если строковое совпадение не сработало напрямую. Ловит случаи вроде
 * "1/2" против эталонного "0.5". */
function evalSimpleNumeric(s: string): number | null {
  const fractionMatch = /^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/.exec(s);
  if (fractionMatch) {
    const den = Number(fractionMatch[2]);
    if (den !== 0) return Number(fractionMatch[1]) / den;
    return null;
  }
  const n = Number(s);
  return Number.isFinite(n) && s !== "" ? n : null;
}

export function answersMatch(userAnswer: string, correctAnswer: string): boolean {
  const a = normalizeAnswerString(userAnswer);
  const b = normalizeAnswerString(correctAnswer);
  if (a === b) return true;
  const numA = evalSimpleNumeric(a);
  const numB = evalSimpleNumeric(b);
  if (numA !== null && numB !== null) {
    return Math.abs(numA - numB) < 1e-9;
  }
  return false;
}

/**
 * Правила контрольных и пробников на сервере (раньше их держала только
 * страница, а экшен и /api/attempts можно вызвать напрямую):
 *  • в задании с лимитом времени после конца отсчёта ответы не принимаются
 *    (отсчёт стартует и при первом ответе через API, без открытия страницы);
 *  • если в задании подсказки выключены, сервер их не отдаёт;
 *  • пока контрольная не сдана, её задачу можно решать и в уроке (иначе
 *    застрял бы «Путь»), но без подсказок — а в результат контрольной
 *    засчитываются только ответы из неё самой (см. homeworkStatus).
 */
async function assignmentRules(
  user: User,
  problemId: string,
  source: "lesson" | "assignment" | "review"
): Promise<{ error?: string; withholdHints: boolean; note?: string }> {
  const containing = (await getHomeworksForStudent(user.id)).filter((h) => h.problemIds.includes(problemId));
  let withholdHints = false;
  let note: string | undefined;
  for (const hw of containing) {
    const isTest = hw.kind !== "homework";
    if (!isTest && hw.allowHints) continue;
    const status = await homeworkStatus(hw, user.id);
    if (status.complete) continue;
    let deadline = await getAssignmentDeadline(hw, user.id);
    if (source === "assignment" && hw.timeLimitMinutes && !deadline) {
      const s = await getOrCreateAssignmentSession(hw.id, user.id);
      deadline = new Date(new Date(s.startedAt).getTime() + hw.timeLimitMinutes * 60000);
    }
    const expired = !!deadline && Date.now() > deadline.getTime();
    if (source === "assignment") {
      if (expired) return { error: "Время на это задание вышло", withholdHints: true };
      if (!hw.allowHints) withholdHints = true;
    } else if (isTest && !expired) {
      withholdHints = true;
      note = `Эта задача есть в твоём задании «${hw.title}», поэтому подсказок к ней пока нет.`;
    }
  }
  return { withholdHints, note };
}

/** Ответы без сети принимаем с давностью до 3 суток. */
export const OFFLINE_ANSWER_MAX_AGE_MS = 72 * 3600_000;

/**
 * Время ответа, решённого без сети (приложение присылает его из очереди).
 * Раньше попытка получала время отправки: решил вечером без связи, связь
 * появилась утром — день в серии не засчитывался. Принимаем только для
 * уроков и повторения (у ДЗ — сроки) и не старше 3 суток, чтобы прошлыми
 * днями нельзя было «дорисовать» серию. Иначе — null (время сервера).
 */
export function offlineAnswerTime(at: Date | undefined, source: string, now = Date.now()): Date | null {
  if (!at || !(at instanceof Date) || Number.isNaN(at.getTime())) return null;
  if (source !== "lesson" && source !== "review") return null;
  const t = at.getTime();
  if (t > now || now - t > OFFLINE_ANSWER_MAX_AGE_MS) return null;
  return at;
}

/**
 * Вся бизнес-логика отправки попытки решения — без ничего специфичного для
 * транспорта (никаких revalidatePath/redirect/NextResponse). Server Action
 * в app/actions.ts и API-роут /api/attempts вызывают ЭТУ функцию и просто
 * по-разному оборачивают результат — так логика не дублируется между вебом
 * и будущим мобильным клиентом.
 */
async function assignedProblem(user: User, problemId: string, homeworkId?: string) {
  const relevant = (await getHomeworksForStudent(user.id)).filter(h =>
    h.problemIds.includes(problemId) && (!homeworkId || h.id === homeworkId));
  if (!relevant.length) return undefined;
  const ordered = relevant.map(h=>h.createdAt).sort();
  const first = await getProblem(problemId,ordered[0]);
  // Старый клиент мог не передавать ID. Не угадываем между разными редакциями.
  if (!homeworkId && first?.legacyScale && ordered.length > 1 &&
      !(await getProblem(problemId,ordered.at(-1)))?.legacyScale) return undefined;
  return first;
}

export async function performSubmitAttempt(
  user: User,
  problemId: string,
  answer: string,
  source: "lesson" | "assignment" | "review",
  image?: string | null,
  opts: { answeredAt?: Date; homeworkId?: string } = {}
) {
  if (typeof problemId !== "string" || typeof answer !== "string") return { error: "Введите ответ" as const };
  const createdAt = offlineAnswerTime(opts.answeredAt, source);
  // Ответ — до 4000 символов: развёрнутое решение влезает, мегабайты — нет.
  answer = answer.slice(0, 4000);
  const problem = source === "assignment"
    ? await assignedProblem(user,problemId,opts.homeworkId) : await getProblem(problemId);
  const courseRevision = problem?.legacyScale ? null : problem?.course?.revision ?? COURSE_REVISION;
  if (!problem) return { error: "Задача не найдена" as const };
  // К развёрнутому решению можно приложить фото/черновик — тогда текст не обязателен.
  const img = problem.answerType === "DETAILED" ? cleanImageDataUrl(image) : null;
  if (img) {
    // Не больше 40 фото решений в сутки: каждое — до 0,7 МБ в базе.
    const recent = await db.execute(sql`
      select count(*)::int as n from attempt_images ai
      join attempts a on a.id = ai.attempt_id
      where a.student_id = ${user.id} and ai.created_at > now() - interval '24 hours'`);
    if (Number((recent.rows[0] as { n: number }).n) >= 40)
      return { error: "Слишком много фото за сутки — попробуй завтра или опиши решение текстом" as const };
  }
  if (!answer.trim() && !img) return { error: "Введите ответ" as const };
  if (!answer.trim() && img) answer = "(решение на фото)";
  // Серверная проверка доступа: Free не должен решать Pro-навыки и DETAILED,
  // а в режиме задания — только задачи из своих заданий. Страница навыка
  // проверяет это же, но экшен можно вызвать напрямую с любым problemId.
  if (!(await canStudentAccessProblem(user, problem, source))) {
    return { error: "Задача недоступна" as const };
  }
  const rules = await assignmentRules(user, problemId, source);
  if (rules.error) return { error: rules.error };

  const existingAttempts = await db
    .select({ id: schema.attempts.id })
    .from(schema.attempts)
    .where(and(eq(schema.attempts.studentId, user.id), eq(schema.attempts.problemId, problemId)))
    .limit(1);
  const isFirstAttempt = existingAttempts.length === 0;

  if (isFirstAttempt) {
    const ok = await db.transaction((tx) => spendEnergy(tx, user.id));
    if (!ok) return { kind: "no_energy" as const, emailUnverified: isEnergyRechargeBlocked(user) };
  }

  if (problem.answerType === "DETAILED") {
    if (user.teacherId) {
      const skill = problem.skillId ? await getSkill(problem.skillId) : undefined;
      // В Telegram — по одному сообщению на решение только вне ДЗ: решения из
      // задания придут одним сообщением «сдал ДЗ, на проверке N».
      const teacherRow = await db
        .select({ tgNotifyHomework: schema.users.tgNotifyHomework })
        .from(schema.users)
        .where(eq(schema.users.id, user.teacherId))
        .limit(1);
      const telegram = source !== "assignment" && teacherRow[0]?.tgNotifyHomework !== false;
      await db.transaction(async (tx) => {
        const attemptId = genId("a");
        await tx.insert(schema.attempts).values({
          courseRevision,
          id: attemptId,
          studentId: user.id,
          problemId,
          answer,
          isCorrect: false,
          source,
          reviewStatus: "pending",
        });
        if (img) await tx.insert(schema.attemptImages).values({ attemptId, data: img });
        await pushNotification(tx, {
          userId: user.teacherId!,
          type: "review_pending",
          title: `${user.name}: решение ждёт проверки`,
          body: `Развёрнутое решение по навыку «${skill?.title ?? ""}» отправлено на проверку${img ? " (с фото)" : ""}.`,
          // Сразу на эту работу в очереди «Проверка решений».
          link: `/teacher/reviews?id=${attemptId}`,
          telegram,
        });
      });
      await safeNotifyHomework(user, problemId, source);
      return { kind: "pending" as const };
    }

    const selfId = genId("a");
    await db.insert(schema.attempts).values({
      courseRevision,
      id: selfId,
      studentId: user.id,
      problemId,
      answer,
      isCorrect: true,
      source,
      reviewStatus: "self_checked",
    });
    if (img) await db.insert(schema.attemptImages).values({ attemptId: selfId, data: img });
    await safeNotifyHomework(user, problemId, source);
    return {
      kind: "correct" as const,
      explanation: problem.explanation,
      correctAnswer: problem.correctAnswer,
      selfChecked: true,
      attemptId: selfId,
      // Предложение платной проверки экспертом (если включена и оплата работает).
      paidReviewPrice: isPaidReviewEnabled() && isYooKassaConfigured() ? getPaidReviewPrice() : null,
    };
  }

  const isCorrect = answersMatch(answer, problem.correctAnswer);

  await db.insert(schema.attempts).values({
    courseRevision,
    id: genId("a"),
    studentId: user.id,
    problemId,
    answer,
    isCorrect,
    source,
    ...(createdAt ? { createdAt } : {}),
  });
  await safeNotifyHomework(user, problemId, source);

  // SRS обновляем только для "обучающих" источников (обычный урок и само
  // повторение) — попытки из ДЗ/контрольных на график повторения не влияют,
  // это отдельный, оценочный контекст.
  if (source === "lesson" || source === "review") {
    await db.transaction((tx) => updateSrsState(tx, user.id, problemId, isCorrect));
  }

  if (isCorrect && source === "lesson" && problem.skillId) {
    const skillProblems = await getProblemsForSkill(problem.skillId);
    const skillProblemIds = new Set(skillProblems.map((p) => p.id));
    const lessonCorrect = await db
      .select({ problemId: schema.attempts.problemId })
      .from(schema.attempts)
      .where(
        and(
          eq(schema.attempts.studentId, user.id),
          eq(schema.attempts.isCorrect, true),
          eq(schema.attempts.source, "lesson")
        )
      );
    const nowSolvedIds = new Set(
      lessonCorrect.filter((a) => skillProblemIds.has(a.problemId)).map((a) => a.problemId)
    );
    if (nowSolvedIds.size === skillProblems.length && skillProblems.length > 0) {
      const skill = await getSkill(problem.skillId);
      const parentLinks = await db
        .select()
        .from(schema.parentLinks)
        .where(eq(schema.parentLinks.studentId, user.id));
      await db.transaction(async (tx) => {
        for (const link of parentLinks) {
          await pushNotification(tx, {
            userId: link.parentId,
            type: "skill_completed",
            title: `${user.name}: пройдена тема «${skill?.title ?? ""}»`,
            body: `Все задачи темы решены верно.`,
            link: `/parent/child/${user.id}`,
          });
        }
      });
    }
  }

  if (isCorrect) {
    // Закрыл ли этот ответ задание дня — для плашки прямо в задаче.
    // Не должно ломать отправку ответа, поэтому ошибки глушим.
    const quests = await questsJustCompleted(user.id).catch(() => ({ titles: [] as string[], allDone: false }));
    return {
      kind: "correct" as const,
      explanation: problem.explanation,
      correctAnswer: problem.correctAnswer,
      questsDone: quests.titles,
      allQuestsDone: quests.allDone,
    };
  }

  const wrongRows = await db
    .select({ id: schema.attempts.id })
    .from(schema.attempts)
    .where(
      and(
        eq(schema.attempts.studentId, user.id),
        eq(schema.attempts.problemId, problemId),
        !problem.revisedContent ? undefined : sql`(${schema.attempts.courseRevision} IS NULL) = ${!!problem.legacyScale}`,
        eq(schema.attempts.isCorrect, false)
      )
    );
  const wrongCount = wrongRows.length;
  const hintIndex = Math.min(wrongCount - 1, problem.hints.length - 1);

  if (rules.withholdHints) {
    return { kind: "wrong" as const, hint: rules.note ?? "", wrongCount, canRevealSolution: false };
  }
  return {
    kind: "wrong" as const,
    hint: problem.hints[hintIndex] ?? "Попробуйте перечитать теорию по этому навыку ещё раз.",
    wrongCount,
    canRevealSolution: wrongCount >= 3,
  };
}

/**
 * Показать ответ и разбор (сайт и мобильное приложение). Правило то же, что в
 * интерфейсе: после трёх неверных попыток или если задача уже решена; только
 * к доступной ученику задаче и не во время контрольной или пробника.
 */
export async function performRevealSolution(
  user: User,
  problemId: string,
  homeworkId?: string
): Promise<{ explanation: string; correctAnswer: string } | { error: string }> {
  if (typeof problemId !== "string") return { error: "Задача не найдена" };
  const problem = homeworkId ? await assignedProblem(user,problemId,homeworkId) : await getProblem(problemId);
  if (!problem) return { error: "Задача не найдена" };
  const accessible =
    (await canStudentAccessProblem(user, problem, "lesson")) ||
    (await canStudentAccessProblem(user, problem, "assignment"));
  if (!accessible) return { error: "Задача недоступна" };

  const assignments = await getHomeworksForStudent(user.id);
  if (assignments.some((h) => h.kind !== "homework" && h.problemIds.includes(problem.id))) {
    return { error: "В контрольной и пробнике ответ не показывается" };
  }
  const own = await db
    .select({ isCorrect: schema.attempts.isCorrect })
    .from(schema.attempts)
    .where(and(eq(schema.attempts.studentId, user.id), eq(schema.attempts.problemId, problem.id),
      !problem.revisedContent ? undefined : sql`(${schema.attempts.courseRevision} IS NULL) = ${!!problem.legacyScale}`));
  const solved = own.some((a) => a.isCorrect === true);
  const wrong = own.filter((a) => a.isCorrect === false).length;
  if (!solved && wrong < 3) return { error: "Ответ откроется после трёх попыток" };
  return { explanation: problem.explanation, correctAnswer: problem.correctAnswer };
}
