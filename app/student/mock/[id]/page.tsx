import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { toPublicProblem } from "@/lib/queries";
import MockRunner from "@/components/mock/MockRunner";
import MockResults from "@/components/mock/MockResults";
import { autoFinishIfExpired, getMockAttempt, getMockImages, getMockProblems } from "@/lib/mock-queries";
import { MOCK_MODES, isMockMode } from "@/lib/mock-exam";
import { isShortMockItem, mockItemMax } from "@/lib/mock-attempt-format";

export default async function MockAttemptPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ resume?: string }>;
}) {
  const { id } = await props.params;
  const { resume } = await props.searchParams;
  const user = (await getSessionUser())!;
  const raw = await getMockAttempt(id, user.id);
  if (!raw) notFound();
  const m = await autoFinishIfExpired(user, raw);

  const problems = await getMockProblems(m);
  const modeTitle = isMockMode(m.mode) ? MOCK_MODES[m.mode].title : "";

  if (!m.finishedAt) {
    const images = await getMockImages(m.id);
    const deadline = m.deadlineAt ? new Date(m.deadlineAt) : null;
    return (
      <MockRunner
        mockId={m.id}
        variant={m.variant}
        modeTitle={modeTitle}
        deadlineAt={deadline?.toISOString() ?? null}
        initialRemaining={deadline ? Math.round((deadline.getTime() - Date.now()) / 1000) : null}
        items={m.items
          .filter((it) => problems.has(it.problemId))
          .map((it) => ({
            n: it.n, short: isShortMockItem(it), maxPoints: mockItemMax(it),
            problem: toPublicProblem(problems.get(it.problemId)!),
          }))}
        initialAnswers={m.answers}
        initialFlags={m.flags}
        initialTimeSpent={m.timeSpent}
        initialImages={images}
        hasTeacher={!!user.teacherId}
        resumed={resume === "1" || Object.keys(m.answers).length > 0}
      />
    );
  }

  return <MockResults m={m} problems={problems} modeTitle={modeTitle} hasTeacher={!!user.teacherId} targetScore={user.targetScore ?? null} studentId={user.id} />;
}
