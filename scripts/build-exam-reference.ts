import { readFileSync, writeFileSync } from "node:fs";
import { EXAM_2027 } from "../lib/exam-quality";

const source = "docs/exam-quality";
const handout = readFileSync(`${source}/reference-01.md`, "utf8").replace(/\r\n/g, "\n");
const key = readFileSync(`${source}/reference-01-key.md`, "utf8").replace(/\r\n/g, "\n");

// Существующие экраны задач показывают обычный текст, включая на телефоне.
function plain(text: string): string {
  const symbols: Record<string, string> = {
    alpha: "α", angle: "∠", cdot: "·", circ: "°", cos: "cos", cup: "∪",
    ge: "≥", in: "∈", infty: "∞", le: "≤", log: "log", lvert: "|",
    ne: "≠", perp: "⊥", pi: "π", pm: "±", rvert: "|", sim: "∼", sin: "sin",
  };
  return text.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+)\$/g, (_, display: string | undefined, inline: string) => {
    const formatted = (display ?? inline).trim()
      .replace(/\^\{([^{}]+)\}/g, "^($1)")
      .replace(/\\dfrac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
      .replace(/\\sqrt(?:\{([^{}]+)\}|\s*([0-9]))/g, (_, group, digit) => group ? `√(${group})` : `√${digit}`)
      .replace(/\\mathbb(?:\{Z\}|\s+Z)/g, "ℤ")
      .replace(/\\vec\s*([a-z])/g, "$1⃗")
      .replace(/\\([a-z]+)/gi, (original: string, name: string) => symbols[name] ?? original)
      .replace(/\^([23])(?!\d)/g, (_, n) => n === "2" ? "²" : "³")
      .replace(/\^°/g, "°")
      .replace(/_\{([^{}]+)\}/g, "_($1)")
      .replace(/\{,\}/g, ",")
      .replace(/-/g, "−");
    if (/[{}\\]/.test(formatted)) throw new Error(`Проверьте запись формулы: ${formatted}`);
    return formatted;
  }).replace(/\*\*/g, "").trim();
}

const conditions = new Map<number, string>();
for (const part of handout.split(/^## Часть \d$/m).slice(1)) {
  for (const section of part.split(/^(?=\*\*\d+\.\*\*)/m).slice(1)) {
    const [, n, text] = /^\*\*(\d+)\.\*\*\s+([\s\S]+)$/.exec(section)!;
    conditions.set(Number(n), plain(text));
  }
}

const rows = new Map<number, { id: string; correctAnswer: string; explanation: string; criteria: { points: number; text: string }[] }>();
for (const [, n, id, answer, explanation] of key.matchAll(/^\| (\d+) \| (EQV1-01-\d+) \| ([^|]+?) \| (.*?) \|$/gm)) {
  rows.set(Number(n), { id, correctAnswer: answer, explanation: plain(explanation), criteria: [] });
}
for (const section of key.split(/^## №/m).slice(1)) {
  const [, n, id, max, body] = /^(\d+) · (EQV1-01-\d+) · (\d+) балла?\s+([\s\S]+)$/.exec(section)!;
  const [solution, rubric] = body.trim().split(/\n\n(?=\*\*\d+\*\* —)/);
  const criteria = [...rubric.matchAll(/\*\*(\d+)\*\* — (.*?)(?=\s+\*\*\d+\*\* —|$)/g)]
    .map(([, points, text]) => ({ points: Number(points), text: plain(text) }));
  if (Number(max) !== EXAM_2027.slots[Number(n) - 1].points || criteria.some((c, i) => c.points !== Number(max) - i)
    || criteria.length !== Number(max) + 1) throw new Error(`Неполные критерии: ${id}`);
  rows.set(Number(n), { id, correctAnswer: plain(solution), explanation: plain(solution), criteria });
}

const tasks = EXAM_2027.slots.map(({ n, level, points }) => {
  const row = rows.get(n);
  const text = conditions.get(n);
  if (!row || !text || row.id !== `EQV1-01-${String(n).padStart(2, "0")}`) throw new Error(`Нет условий или ключа №${n}`);
  const answerType = n <= EXAM_2027.shortThrough ? "NUMBER" : "DETAILED";
  return { ...row, ...(answerType === "DETAILED" ? { explanation: "" } : {}), n, level, points, answerType, text };
});

const output = "lib/mock-reference-01.json";
const json = JSON.stringify(tasks, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8").replace(/\r\n/g, "\n") !== json) {
    throw new Error("Обновите данные: npx tsx scripts/build-exam-reference.ts");
  }
} else {
  writeFileSync(output, json);
}
