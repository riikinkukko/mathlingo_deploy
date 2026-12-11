"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { changeMistakeVisibility, parseMistakeChange } from "@/lib/mistake-dismissals";

export async function changeMistakeAction(input: unknown): Promise<boolean> {
  const user = await getSessionUser();
  const change = parseMistakeChange(input);
  if (user?.role !== "STUDENT" || !change) return false;
  const ok = await changeMistakeVisibility(user.id, change);
  if (ok) revalidatePath("/student", "layout");
  return ok;
}
