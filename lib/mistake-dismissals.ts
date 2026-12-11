import { and, eq, sql } from "drizzle-orm";
import { db } from "./db/client";
import { mistakeDismissals, users } from "./db/schema";
import { getMistakesForStudent } from "./queries";

type Selection = { problemId: string; revision: string };
type Change = { action: "clear" } | { action: "hide" | "undo"; item: Selection };

export function parseMistakeChange(input: unknown): Change | null {
  if (!input || typeof input !== "object" || !("action" in input)) return null;
  if (input.action === "clear") return { action: "clear" };
  if (input.action !== "hide" && input.action !== "undo") return null;
  if (!("item" in input) || !input.item || typeof input.item !== "object") return null;
  const { item } = input;
  if (!("problemId" in item) || typeof item.problemId !== "string" || !item.problemId || item.problemId.length > 200 ||
      !("revision" in item) || typeof item.revision !== "string" || !item.revision || item.revision.length > 420) return null;
  return { action: input.action, item: { problemId: item.problemId, revision: item.revision } };
}

export async function changeMistakeVisibility(studentId: string, change: Change): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [student] = await tx.select({ id: users.id }).from(users).where(eq(users.id, studentId)).for("update");
    if (!student) return false;
    if (change.action === "undo") {
      const { problemId, revision } = change.item;
      await tx.delete(mistakeDismissals).where(and(eq(mistakeDismissals.studentId, studentId),
        eq(mistakeDismissals.problemId, problemId), eq(mistakeDismissals.revision, revision)));
      return true;
    }
    const current = await getMistakesForStudent(studentId, false, tx);
    const selected = change.action === "clear" ? current.filter((m) => m.resolved) :
      current.filter((m) => m.problem.id === change.item.problemId && m.revision === change.item.revision);
    if (change.action === "hide" && !selected.length) return false;
    if (selected.length) {
      await tx.insert(mistakeDismissals).values(selected.map((m) => ({
        studentId, problemId: m.problem.id, revision: m.revision,
      }))).onConflictDoUpdate({ target: [mistakeDismissals.studentId, mistakeDismissals.problemId],
        set: { revision: sql`excluded.revision` },
      });
    }
    return true;
  });
}
