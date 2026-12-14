export const REFERENCE_VARIANT = 1;
export const REFERENCE_EXAM_MAX = 32;

export function isReferenceProblem(id: string | null | undefined): boolean {
  return /^(?:EQV1-01|EQV2-06-r2|EQV2-(?:0[1-9]|1[0-9]|20))-(0[1-9]|1[0-9])$/.test(id ?? "");
}

export function referenceMaxPoints(id: string | null | undefined): number | undefined {
  if (!id || !isReferenceProblem(id)) return undefined;
  const n = Number(id.slice(-2));
  return n <= 12 ? 1 : [2, 3, 2, 2, 3, 4, 4][n - 13];
}
