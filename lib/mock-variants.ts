import { readFileSync } from "node:fs";
import { isBlankAnswer } from "./mock-exam";
import type { MockAttemptItem } from "./mock-attempt-format";
import { referenceMaxPoints } from "./mock-reference-id";
import type { ExamPlotSpec } from "./types";

function check(valid: unknown, where: string): asserts valid {
  if (!valid) throw new Error("Ошибка каталога EQV2 · " + where);
}

const nonempty = (x: unknown): x is string => typeof x === "string" && x.trim().length > 0;
const coord = (x: unknown) => Number.isFinite(x) && Math.abs(Number(x)) <= 10000;
const normalized = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s/g, "");
const pad = (n: number) => String(n).padStart(2, "0");

function plot(d: ExamPlotSpec, id: string): ExamPlotSpec {
  check(d?.kind === "examPlot" && Array.isArray(d.range) && d.range.length === 4 && d.range.every(coord), id);
  const [l, r, b, t] = d.range;
  check(l < r && b < t && r-l <= 40 && t-b <= 40 && d.range.every(Number.isInteger), id);
  check(Array.isArray(d.curves) && d.curves.length > 0 && d.curves.length <= 2, id);
  const curves = d.curves.map(({ label, points }) => {
    check(nonempty(label) && Array.isArray(points) && points.length >= 2 && points.length <= 1000, id);
    check(points.every(p => Array.isArray(p) && p.length === 2 && p.every(coord)), id);
    return { label, points };
  });
  check(Array.isArray(d.marks) && d.marks.length <= 20, id);
  check(d.marks.every(p => Array.isArray(p) && p.length === 3 && coord(p[0]) && coord(p[1])
    && p[0] >= l && p[0] <= r && p[1] >= b && p[1] <= t && typeof p[2] === "string"), id);
  return { kind: "examPlot", range: d.range, curves, marks: d.marks };
}

/** No bank lookups. A broken edition must never be repaired by borrowing a task. */
export function parseCatalog(json: string) {
  const data = JSON.parse(json);
  check(data?.format === 2027 && data.variantSet === "EQV2" && data.shortThrough === 12
    && Array.isArray(data.variants) && [5, 10, 15, 20].includes(data.variants.length), "формат");
  const catalog = new Map<number, MockAttemptItem[]>();
  const texts = new Set<string>();
  const families = new Set<string>();
  for (const v of data.variants) {
    const number = v.variant;
    const id = "EQV2-" + pad(number);
    check(Number.isInteger(number) && number === catalog.size + 1
      && v.id === id && v.revision === (number === 6 ? "2" : "1") && v.minutes === 235 && v.maxPrimary === 32
      && Array.isArray(v.problems) && v.problems.length === 19, id);
    const items: MockAttemptItem[] = [];
    for (const p of v.problems) {
      const n = items.length + 1;
      // The draft of 06 may have used its original IDs in mistake records.
      const sourceId = id + "-" + pad(n);
      const problemId = number === 6 ? id + "-r2-" + pad(n) : sourceId;
      const needsPlot = n === 11 || (n === 8 && number !== 4 && number !== 8);
      check((p.diagram != null) === needsPlot, problemId);
      const points = referenceMaxPoints(problemId);
      check(points && p.id === sourceId && p.n === n && p.points === points
        && ["Б", "П", "В"].includes(p.level) && nonempty(p.text) && nonempty(p.correctAnswer)
        && nonempty(p.explanation) && nonempty(p.editorial?.family), problemId);
      const text = normalized(p.text);
      const family = n + "/" + normalized(p.editorial.family);
      check(!texts.has(text) && !families.has(family), problemId);
      texts.add(text);
      families.add(family);
      check(n <= 12 ? p.answerType === "NUMBER" && isBlankAnswer(p.correctAnswer) && p.correctAnswer.length <= 17
        : p.answerType === "DETAILED", problemId);
      if ([13, 14, 17, 19].includes(n)) {
        const markers = p.text.match(/(?:^|\s)[абв]\)/gu)?.map((s: string) => s.trim()).join("");
        check(markers === (n === 19 ? "а)б)в)" : "а)б)"), problemId);
      }
      check(Array.isArray(p.criteria) && p.criteria.length === points + 1, problemId);
      const criteria = [];
      for (const c of p.criteria) {
        check(c.points === criteria.length && nonempty(c.text), problemId);
        criteria.push({ points: c.points, text: c.text });
      }
      items.push({ n, problemId, edition: { id, revision: v.revision }, reference: {
        maxPoints: points, criteria: criteria.reverse(),
        problem: {
          id: problemId, text: p.text, answerType: p.answerType, correctAnswer: p.correctAnswer,
          explanation: p.explanation, hints: [], difficulty: p.level === "Б" ? 1 : p.level === "П" ? 2 : 3,
          egeTaskNumber: n, ...(p.diagram == null ? {} : { diagram: plot(p.diagram, problemId) }),
        },
      } });
    }
    catalog.set(number, items);
  }
  return catalog;
}

let cache: { path: string; catalog: ReturnType<typeof parseCatalog> } | undefined;

function catalog() {
  const path = process.env.MOCK_CATALOG_PATH;
  if (!path) return new Map<number, MockAttemptItem[]>();
  if (cache?.path !== path) cache = { path, catalog: parseCatalog(readFileSync(path, "utf8")) };
  return cache.catalog;
}

export function publishedMockNumbers() {
  return [...catalog().keys()].sort((a, b) => a - b);
}

export function newMockItems(variant: number, part2: boolean) {
  const items = catalog().get(variant);
  return items && structuredClone(items.slice(0, part2 ? 19 : 12));
}
