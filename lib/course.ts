export const COURSE_POINTS = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 3, 2, 2, 3, 4, 4] as const;
export const EXAM_TASK_COUNT = COURSE_POINTS.length;
export const PART1_LAST = 12;
export const COURSE_REVISION = "profile-19-v1";
export function courseNumber(value: string) {
  const n = Number(value);
  return /^[1-9]\d?$/.test(value) && n <= EXAM_TASK_COUNT ? n : null;
}

export type Course = {
  revision: string;
  family: string;
  model: string;
  category: "prep" | "training" | "exam";
  review: "candidate" | "training" | "review" | "corrected" | "prep" | "verified";
  source: "registry" | "original";
};
export function courseLabel(course?: Course) {
  if (!course) return undefined;
  if (course.review === "review") return "На проверке у редактора";
  return { prep: "Подготовительное", training: "Тренировочное", exam: "Экзаменационное" }[course.category];
}

export interface PreviousCourse {
  until: string;
  egeTaskNumber: number | null;
  text: string;
  correctAnswer: string;
  explanation: string;
  hints: string[];
  keyFormula: string | null;
}
