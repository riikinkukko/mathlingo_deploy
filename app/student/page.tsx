import VerifyEmailReminder from "@/components/VerifyEmailReminder";
import { cookies } from "next/headers";
import { getSessionUser } from "@/lib/auth";
import RememberTopic from "@/components/RememberTopic";
import { TOPIC_COOKIE } from "@/lib/topic-cookie";
import { computeExamPlan, perDayLabel } from "@/lib/exam-plan";
import {
  getCurriculum,
  computeStudentProgress,
  computeXp,
  computeStreak,
  getPathStates,
  getProblemsForSkill,
  getHomeworksForStudent,
  homeworkStatus,
  isStandaloneStudent,
  getEffectiveEnergy,
  isEnergyRechargeBlocked,
  minutesUntilNextEnergy,
  getDueReviewCount,
  getLevelInfo,
  LEVELS,
  isEffectivelyPro,
  computeDailyGoal,
  computeWeekActivity,
  getWeakSkillsForStudent,
  getMistakesForStudent,
  getNotificationsForUser,
  getUnreadNotificationCount,
  FREE_MAX_ENERGY,
  getUpcomingLessonsForStudent,
  getUserById,
} from "@/lib/queries";
import NextLessonCard from "@/components/NextLessonCard";
import TeacherInviteBanner from "@/components/TeacherInviteBanner";
import { getPendingInvitesForStudent } from "@/lib/teacher-invites";
import { pluralRu } from "@/lib/pluralize";
import StudentDashboardHeader, { DailyGoalBar } from "@/components/StudentDashboardHeader";
import StudentSidebar from "@/components/StudentSidebar";
import StudentRightColumn from "@/components/StudentRightColumn";
import DailyQuestsCard from "@/components/DailyQuestsCard";
import { getDailyQuests } from "@/lib/daily-quests";
import BottomTabBar from "@/components/BottomTabBar";
import { publishedMockNumbers } from "@/lib/mock-variants";
import { targetScoreRecommendation } from "@/lib/curriculum-recommendations";
import Mascot from "@/components/Mascot";
import VerticalSkillPath from "@/components/VerticalSkillPath";
import HorizontalSkillPath from "@/components/HorizontalSkillPath";
import { IconCrown, IconStar, IconFlame } from "@/components/icons";
import StatChip from "@/components/StatChip";

const GEO_TIPS = [
  "Ещё немного — и цель дня закрыта. Серия не оборвётся!",
  "Регулярность важнее длинных сессий — 10 минут каждый день лучше часа раз в неделю.",
  "Если задача не поддаётся — открой формулу-подсказку, это не считается поражением.",
  "Повторение без энергии — отличный способ занять свободную минуту.",
];

export default async function StudentDashboard(
  props: {
    searchParams: Promise<{ topic?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const user = (await getSessionUser())!;

  // Все 12 запросов ниже зависят только от user.id, известного уже сейчас —
  // никакой из них не нуждается в результате другого. Раньше шли строго
  // последовательно (await X; await Y; ...) — 12 круговых задержек до сети
  // Neon подряд. Теперь — один Promise.all, то есть по факту одна задержка
  // вместо двенадцати. Это оказалось главной причиной "долгой загрузки" —
  // не хостинг, а водопад запросов на самом тяжёлом экране приложения.
  const [
    curriculum,
    progress,
    xp,
    streak,
    dailyGoal,
    weekActivity,
    weakSkills,
    notifications,
    unreadCount,
    mistakes,
    allHw,
    dueReviewCount,
    upcomingLessons,
    teacher,
    quests,
  ] = await Promise.all([
    getCurriculum(),
    computeStudentProgress(user.id),
    computeXp(user.id),
    computeStreak(user.id),
    computeDailyGoal(user.id),
    computeWeekActivity(user.id),
    getWeakSkillsForStudent(user.id),
    getNotificationsForUser(user.id),
    getUnreadNotificationCount(user.id),
    getMistakesForStudent(user.id, true),
    getHomeworksForStudent(user.id),
    getDueReviewCount(user.id),
    // Занятия есть только у учеников репетитора.
    user.teacherId ? getUpcomingLessonsForStudent(user.id) : Promise.resolve([]),
    user.teacherId ? getUserById(user.teacherId) : Promise.resolve(undefined),
    getDailyQuests(user.id),
  ]);
  const nextLessons = upcomingLessons.slice(0, 3);

  // Дашборд теперь может обслуживать несколько предметов (тем) — без этого
  // фильтра curriculum.flatMap ниже слил бы навыки Планиметрии и Теории
  // вероятности в одну общую последовательность. По умолчанию (без ?topic=
  // в URL) — просто первая тема, чтобы все существующие ссылки на /student
  // продолжали работать как раньше.
  // Без ?topic= берём последний выбранный предмет из cookie (RememberTopic),
  // иначе после перехода по вкладкам «Путь» сбрасывался на первый предмет.
  const defaultTopic = curriculum[0];
  const savedTopicId = (await cookies()).get(TOPIC_COOKIE)?.value;
  const selectedTopic =
    curriculum.find((t) => t.topic.id === searchParams.topic) ??
    curriculum.find((t) => t.topic.id === savedTopicId) ??
    defaultTopic;
  const curriculumFull = curriculum;
  const curriculumFiltered = selectedTopic ? [selectedTopic] : [];
  const targetScoreRec = targetScoreRecommendation(user.targetScore);

  const level = getLevelInfo(xp);
  const nextLevelTitle = LEVELS[level.index + 1]?.title ?? null;
  const unresolvedMistakesCount = mistakes.filter((m) => !m.resolved).length;
  const hwStatuses = await Promise.all(allHw.map((h) => homeworkStatus(h, user.id)));
  const pendingHw = allHw.filter((_, i) => !hwStatuses[i].complete);

  const standalone = isStandaloneStudent(user);
  // Приглашения от репетиторов — только у самостоятельного ученика.
  const invites = standalone ? await getPendingInvitesForStudent(user.id) : [];
  // Рендерим всегда (пустой список → null): после «Принять» страница
  // перерисовывается, а баннер остаётся смонтированным и показывает «Готово».
  const inviteBanner = <TeacherInviteBanner invites={invites.map((i) => ({ id: i.id, teacherName: i.teacherName }))} />;
  const isFreeStandalone = standalone && !isEffectivelyPro(user);
  const energy = standalone ? Math.floor(getEffectiveEnergy(user)) : null;

  const allSkills = curriculumFiltered.flatMap((t) => t.chapters.flatMap((c) => c.skills));
  const pathStates = getPathStates(allSkills, progress);
  const doneCount = allSkills.filter((s) => pathStates[s.id] === "done").length;

  const problemCountPairs = await Promise.all(
    allSkills.map(async (s) => [s.id, (await getProblemsForSkill(s.id)).length] as const)
  );
  const problemCountBySkill = new Map(problemCountPairs);

  // Текущая глава — та, что содержит навык в статусе "current" (либо первая
  // не полностью пройденная). На ней сфокусирован главный экран — остальные
  // главы получают только компактный тизер внизу (полный список — на
  // отдельной странице программы).
  let currentChapter: (typeof curriculum)[number]["chapters"][number] | null = null;
  let currentChapterIdx = 0;
  outer: for (const { chapters } of curriculumFiltered) {
    for (let i = 0; i < chapters.length; i++) {
      const allDone = chapters[i].skills.every((s) => pathStates[s.id] === "done");
      if (!allDone) {
        currentChapter = chapters[i];
        currentChapterIdx = i;
        break outer;
      }
    }
  }
  if (!currentChapter) {
    currentChapter = curriculumFiltered[0]?.chapters[0] ?? null;
  }
  const chapterLockedByPlan = isFreeStandalone && currentChapterIdx > 0;

  const currentSkill = currentChapter?.skills.find((s) => pathStates[s.id] === "current");
  const currentSkillProblems = currentSkill ? problemCountBySkill.get(currentSkill.id) ?? 0 : 0;
  const currentSkillSolved = currentSkill ? progress[currentSkill.id]?.solved ?? 0 : 0;
  const remaining = Math.max(0, currentSkillProblems - currentSkillSolved);
  const estMinutes = Math.max(2, remaining * 2);

  const chapterDoneCount = currentChapter ? currentChapter.skills.filter((s) => pathStates[s.id] === "done").length : 0;

  const tip = GEO_TIPS[new Date().getDate() % GEO_TIPS.length];
  const todayLabel = new Date()
    .toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" })
    .toUpperCase();
  const firstName = user.name.split(" ")[0];

  // Совсем новый ученик (ни одного верного ответа) — «Первый урок / Начать»
  // вместо «Продолжить / Решать дальше»: продолжать ещё нечего.
  const isNewbie = xp === 0;
  // Энергия на нуле: не зовём «Решать дальше» в стену — говорим, когда она
  // вернётся и что можно делать без неё.
  const energyOut = energy !== null && Number.isFinite(energy) && energy <= 0;
  const energyNextMin = energyOut ? minutesUntilNextEnergy(user) : 0;
  const energyBlocked = energyOut && isEnergyRechargeBlocked(user);
  const heroCard = currentSkill && !chapterLockedByPlan && energyOut ? (
    <div className="rounded-[22px] bg-pine-dark p-6 text-white">
      <p className="text-[11px] font-black uppercase tracking-wide text-white/60">Энергия закончилась · {currentSkill.title}</p>
      <h1 className="mt-1.5 font-display text-2xl font-black leading-tight">
        {energyBlocked ? "Подтверди email — и энергия начнёт восстанавливаться" : `Новая энергия — через ${energyNextMin} мин`}
      </h1>
      <p className="mt-1.5 text-[14px] font-semibold text-white/75">
        Каждая новая задача тратит 1 энергию, +1 возвращается каждые 30 минут. Повторение и «Мои ошибки» — без энергии.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {dueReviewCount > 0 ? (
          <a href={`/student/review?topic=${selectedTopic?.topic.id ?? ""}`} className="inline-flex h-[52px] items-center rounded-pill bg-pine-strong px-6 text-[15px] font-black text-white">
            Повторить {dueReviewCount} {pluralRu(dueReviewCount, ["задачу", "задачи", "задач"])} →
          </a>
        ) : (
          <a href="/student/mistakes" className="inline-flex h-[52px] items-center rounded-pill bg-pine-strong px-6 text-[15px] font-black text-white">
            Мои ошибки →
          </a>
        )}
        <a href={energyBlocked ? "/student/profile#email" : "/student/upgrade"} className="inline-flex h-[52px] items-center rounded-pill border-2 border-white/40 px-6 text-[15px] font-black text-white">
          {energyBlocked ? "Подтвердить email" : "Pro — без ограничений"}
        </a>
      </div>
    </div>
  ) : currentSkill && !chapterLockedByPlan ? (
    <a
      href={`/student/skill/${currentSkill.id}`}
      className="block rounded-[22px] bg-pine-dark p-6 text-white transition hover:brightness-105"
    >
      <p className="text-[11px] font-black uppercase tracking-wide text-white/60">
        {isNewbie ? "Первый урок" : "Продолжить"} · {currentChapter?.chapter.title}
      </p>
      <h1 className="mt-1.5 font-display text-2xl font-black leading-tight">{currentSkill.title}</h1>
      <p className="mt-1.5 text-[14px] font-semibold text-white/75">
        Осталось {remaining} {pluralRu(remaining, ["задача", "задачи", "задач"])} · ~{estMinutes} мин
        {energy !== null && Number.isFinite(energy) &&
          (energy < remaining
            ? ` · энергии хватит на ${energy} ${pluralRu(energy, ["задачу", "задачи", "задач"])}`
            : ` · ${remaining} ${pluralRu(remaining, ["энергия", "энергии", "энергии"])}`)}
      </p>
      <span className="mt-5 inline-flex h-[52px] items-center justify-center rounded-pill bg-pine-strong px-8 text-[15px] font-black text-white shadow-[0_3px_0_0_rgba(0,0,0,0.25)]">
        {isNewbie ? "Начать →" : "Решать дальше →"}
      </span>
    </a>
  ) : chapterLockedByPlan ? (
    <a
      href="/student/upgrade"
      className="block rounded-[22px] bg-gradient-to-br from-amber to-coral p-6 text-white"
    >
      <p className="text-[11px] font-black uppercase tracking-wide text-white/70">PRO</p>
      <h1 className="mt-1.5 font-display text-2xl font-black leading-tight">
        Открой «{currentChapter?.chapter.title}» и весь курс
      </h1>
      <p className="mt-1.5 text-[14px] font-semibold text-white/85">
        На бесплатном плане доступна только первая глава
      </p>
      <span className="mt-5 inline-flex h-[52px] items-center justify-center rounded-pill bg-white px-8 text-[15px] font-black text-coral">
        Что даёт Pro →
      </span>
    </a>
  ) : (
    <div className="rounded-[22px] bg-pine-dark p-6 text-center text-white">
      <Mascot mood="celebrating" size={72} float={false} className="mx-auto" />
      <p className="mt-2 font-display text-xl font-black">Вся программа пройдена!</p>
      <p className="mt-1 text-sm text-white/75">Загляни в повторение — там всегда есть чем заняться.</p>
    </div>
  );

  // Самостоятельному Free-ученику сразу говорим про подтверждение почты —
  // раньше он узнавал об этом, только когда кончалась энергия.
  const heroBlock = (
    <>
      {isNewbie && (
        // Значки в шапке без подписей — новичку объясняем один раз, пока он не решил первую задачу.
        <p className="rounded-2xl bg-white px-4 py-2.5 text-[13px] leading-snug text-ink-soft">
          Значки сверху: огонёк — серия дней подряд, звезда — опыт за решённые задачи
          {standalone ? ", батарейка — энергия на новые задачи" : ""}. Нажми на значок, чтобы узнать больше.
        </p>
      )}
      {heroCard}
      {standalone && !user.emailVerifiedAt && !energyOut && isEnergyRechargeBlocked(user) && (
        <VerifyEmailReminder compact informal reason="Подтверди email — тогда энергия будет восстанавливаться" />
      )}
    </>
  );

  const tiles = (
    <>
      <a href={`/student/review?topic=${selectedTopic?.topic.id ?? ""}`} className="flex-1 rounded-2xl bg-violet-light px-3.5 py-3 transition hover:brightness-95">
        <p className="text-[11px] font-black uppercase tracking-wide text-violet-text">Повторение</p>
        <p className="mt-1 font-display text-[17px] font-black text-ink">
          {dueReviewCount} {pluralRu(dueReviewCount, ["задача", "задачи", "задач"])}
        </p>
        <p className="text-[12px] font-semibold text-ink-soft">без энергии</p>
      </a>
      {standalone ? (
        <a href="/student/mock" className="flex-1 rounded-2xl bg-amber-light px-3.5 py-3 transition hover:brightness-95">
          <p className="text-[11px] font-black uppercase tracking-wide text-amber-text">Пробники</p>
          <p className="mt-1 font-display text-[17px] font-black text-ink">{publishedMockNumbers().length} вариантов</p>
          <p className="text-[12px] font-semibold text-ink-soft">в формате ЕГЭ</p>
        </a>
      ) : (
        <a href="/student/homework" className="flex-1 rounded-2xl bg-amber-light px-3.5 py-3 transition hover:brightness-95">
          <p className="text-[11px] font-black uppercase tracking-wide text-amber-text">Домашка</p>
          <p className="mt-1 font-display text-[17px] font-black text-ink">
            {pendingHw.length} {pluralRu(pendingHw.length, ["задание", "задания", "заданий"])}
          </p>
          <p className="text-[12px] font-semibold text-ink-soft">
            {pendingHw.length > 0 ? pluralRu(pendingHw.length, ["ждёт выполнения", "ждут выполнения", "ждут выполнения"]) : allHw.length > 0 ? "всё выполнено" : "пока нет"}
          </p>
        </a>
      )}
    </>
  );

  const programTeaser = (
    <a href={`/student/program?topic=${selectedTopic?.topic.id ?? ""}`} className="block rounded-2xl border border-dashed border-line bg-white px-4 py-3.5 transition hover:border-pine">
      <p className="flex items-center gap-1.5 font-display text-sm font-black text-ink">
        {isFreeStandalone && <IconCrown className="h-4 w-4 text-amber" />}
        Программа курса
      </p>
      <p className="mt-1 text-[12px] text-ink-soft">
        {curriculumFiltered[0]?.chapters.length ?? 0} глав ·{" "}
        {allSkills.length} {pluralRu(allSkills.length, ["навык", "навыка", "навыков"])} · пройдено {doneCount}
      </p>
    </a>
  );

  return (
    <div>
      {/* ---------- МОБИЛЬНАЯ РАСКЛАДКА (< 1024px) ---------- */}
      <div className="min-h-screen bg-paper pb-24 lg:hidden">
        <StudentDashboardHeader
          userId={user.id}
          levelTitle={level.title}
          xp={xp}
          streak={streak}
          energy={energy}
          energyMax={FREE_MAX_ENERGY}
        />
        {selectedTopic && <RememberTopic topicId={selectedTopic.topic.id} />}
        <main className="space-y-4 px-[18px] py-4">
          {inviteBanner}
          <DailyGoalBar done={dailyGoal.done} total={dailyGoal.total} streak={streak} />
          <NextLessonCard lessons={nextLessons} teacherName={teacher?.name} />
          {(() => {
            const plan = computeExamPlan(progress);
            return (
              <a
                href="/student/profile"
                className="flex items-center justify-between gap-3 rounded-2xl bg-pine-light/60 px-4 py-2.5 text-[13px] font-bold text-pine-dark"
              >
                <span className="min-w-0 truncate">
                  {user.dreamUniversity ? `${user.dreamUniversity} · ` : ""}до ЕГЭ ~{plan.daysLeft} дн. ·{" "}
                  {plan.remainingSkills > 0 ? `план: ${perDayLabel(plan.perDay)} в день` : "программа пройдена"}
                </span>
                <span aria-hidden>›</span>
              </a>
            );
          })()}
          {heroBlock}
          <div className="flex gap-2.5">{tiles}</div>
          {/* Под главной кнопкой «Продолжить», чтобы не отодвигать её вниз. */}
          <DailyQuestsCard data={quests} compact />
          {currentChapter && !chapterLockedByPlan && (
            <div>
              <div className="mb-3 flex items-center justify-between px-1">
                <p className="text-[12px] font-black uppercase tracking-wide text-ink-soft">
                  {currentChapter.chapter.title}
                </p>
                <p className="text-[12px] font-bold text-ink-soft">
                  {chapterDoneCount}/{currentChapter.skills.length}
                </p>
              </div>
              <VerticalSkillPath
                skills={currentChapter.skills.map((s) => ({
                  id: s.id,
                  title: s.title,
                  state: pathStates[s.id],
                  problemsCount: problemCountBySkill.get(s.id) ?? 0,
                  factsCount: s.theoryCards.length,
                  solvedCount: progress[s.id]?.solved ?? 0,
                }))}
              />
            </div>
          )}
          {/* Совет по целевому баллу — под путём, а не над главной кнопкой. */}
          {targetScoreRec && (
            <div className="rounded-xl bg-teal-light/60 px-3.5 py-2.5 text-[12px] text-teal-text">
              {targetScoreRec}
            </div>
          )}
          {programTeaser}
        </main>
        <BottomTabBar reviewCount={dueReviewCount} mistakesCount={unresolvedMistakesCount} homeworkLabel={standalone ? "Пробники" : "Домашка"} standalone={standalone} />
      </div>

      {/* ---------- ДЕСКТОПНАЯ РАСКЛАДКА (≥ 1024px) ---------- */}
      <div className="hidden min-h-screen bg-paper lg:block">
        <StudentSidebar
          active="path"
          reviewCount={dueReviewCount}
          homeworkCount={pendingHw.length}
          homeworkLabel={standalone ? "Пробники" : "Домашка"}
          mistakesCount={unresolvedMistakesCount}
          energy={energy}
          energyMax={FREE_MAX_ENERGY}
          isPro={!standalone || isEffectivelyPro(user)}
          notifications={notifications}
          unreadCount={unreadCount}
          standalone={standalone}
        />
        <div className="ml-[236px] flex gap-6 px-8 py-6">
          <main className="min-w-0 flex-1 space-y-5">
            {inviteBanner}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[12px] font-black uppercase tracking-wide text-ink-soft">{todayLabel}</p>
                <h1 className="mt-0.5 font-display text-2xl font-black text-ink">
                  Привет, {firstName}. {dailyGoal.total - dailyGoal.done > 0
                    ? `Осталось ${dailyGoal.total - dailyGoal.done} ${pluralRu(dailyGoal.total - dailyGoal.done, ["задача", "задачи", "задач"])} до цели дня.`
                    : "Цель дня закрыта!"}
                </h1>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StatChip
                  size="sm"
                  label={`Опыт: ${xp} XP`}
                  className="bg-pine-light text-pine-dark"
                  title={`Опыт: ${xp} XP`}
                  text="+10 XP за каждую решённую задачу и бонус за урок без ошибок. Опыт повышает уровень."
                  href="/student/profile"
                  linkLabel="Уровень и достижения"
                >
                  <IconStar className="h-4 w-4" />
                  {xp} XP
                </StatChip>
                {/* Серия 0 — нейтрально, как в мобильной шапке. Колокольчик уже есть в боковой панели. */}
                <StatChip
                  size="sm"
                  label={`Серия: ${streak} ${pluralRu(streak, ["день", "дня", "дней"])} подряд`}
                  className={streak > 0 ? "bg-coral-light text-coral-text" : "border border-line bg-white text-ink-soft"}
                  title={`Серия: ${streak} ${pluralRu(streak, ["день", "дня", "дней"])}`}
                  text="Сколько дней подряд ты решаешь хотя бы одну задачу. Пропустишь день — выручит заморозка ❄️, если она есть, иначе серия начнётся заново."
                  href="/student/profile"
                  linkLabel="Мой прогресс"
                >
                  <IconFlame className="h-4 w-4" />
                  {streak}
                </StatChip>
              </div>
            </div>

            {targetScoreRec && (
              <div className="rounded-xl bg-teal-light/60 px-4 py-3 text-[13px] text-teal-text">
                {targetScoreRec}
              </div>
            )}

            <NextLessonCard lessons={nextLessons} teacherName={teacher?.name} />
            {heroBlock}
            <div className="flex gap-3">{tiles}</div>

            {currentChapter && !chapterLockedByPlan && (
              <div className="card p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-display text-lg font-black text-ink">{currentChapter.chapter.title}</h2>
                  <p className="text-[13px] font-bold text-ink-soft">
                    {chapterDoneCount} из {currentChapter.skills.length} навыков
                  </p>
                </div>
                <HorizontalSkillPath
                  skills={currentChapter.skills.map((s) => ({
                    id: s.id,
                    title: s.title,
                    state: pathStates[s.id],
                    problemsCount: problemCountBySkill.get(s.id) ?? 0,
                    solvedCount: progress[s.id]?.solved ?? 0,
                  }))}
                />
              </div>
            )}

            {programTeaser}
          </main>

          <StudentRightColumn
            quests={<DailyQuestsCard data={quests} compact />}
            level={level}
            nextLevelTitle={nextLevelTitle}
            weekActivity={weekActivity}
            weakSkills={weakSkills}
            tip={tip}
          />
        </div>
      </div>
    </div>
  );
}
